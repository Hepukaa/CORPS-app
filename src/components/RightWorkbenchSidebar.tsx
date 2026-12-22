import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Bell,
  ChevronRight,
  ExternalLink,
  Eye,
  HeartPulse,
  Maximize2,
  MessageSquare,
  Minimize2,
  Pin,
  PinOff,
  Play,
  Radio,
  Square,
  Users,
} from 'lucide-react';
import {
  FriendRequestRecord,
  LivePresenceEntry,
  PartyActionRequest,
  PartyChatMessage,
  PartyCollection,
  PartyInviteRecord,
  SharedCharacterSnapshot,
} from '../lib/storage';
import {
  PresenceStatusBadge,
  parseSharedCharacterPayload,
} from './LiveCharacterViewerModal';
import { CharacterPortrait } from './CharacterPortrait';
import {
  UserAvatarBadge,
  UserProfilePopoverModal,
  UserProfileTarget,
} from './UserProfilePopoverModal';
import { computeMemberDamageSummary } from './PartyCollaborationPanels';
import { CommsTab, DirectMessagesModal, DmPeerContact } from './DirectMessagesModal';

export type SidebarPanelId = 'party' | 'dm' | 'party_chat' | 'requests';

interface RightWorkbenchSidebarProps {
  open: boolean;
  sticky?: boolean;
  onStickyChange?: (sticky: boolean) => void;
  wideDrawer?: boolean;
  onWideDrawerChange?: (wide: boolean) => void;
  topOffsetPx?: number;
  activePanel: SidebarPanelId;
  showPartyQuickTab: boolean;
  onSelectPanel: (panel: SidebarPanelId) => void;
  onClose: () => void;
  user: User | null;
  knownPeers: DmPeerContact[];
  initialPeerUid?: string | null;
  activePartyCode: string | null;
  activePartyMeta: PartyCollection | null;
  availableParties?: { code: string; name: string }[];
  onSelectPartyCode?: (code: string) => void;
  blockedUids?: string[];
  friendRequests?: FriendRequestRecord[];
  partyInvites?: PartyInviteRecord[];
  onAcceptPartyInvite?: (partyCode: string, partyName: string) => Promise<void>;
  campaignPanelNode?: React.ReactNode | ((wideDrawer: boolean) => React.ReactNode);
  partyMembers: SharedCharacterSnapshot[];
  partyPresence: LivePresenceEntry[];
  partyChatMessages: PartyChatMessage[];
  actionRequests: PartyActionRequest[];
  unreadDmCount: number;
  unreadPartyChatCount: number;
  unreadMentionCount?: number;
  isMyCombatTurn?: boolean;
  pendingRequestsCount: number;
  onApproveActionRequest?: (req: PartyActionRequest) => Promise<void>;
  onDeclineActionRequest?: (req: PartyActionRequest) => Promise<void>;
  onUndoActionRequest?: (req: PartyActionRequest) => Promise<void>;
  onToggleCampaignActive?: (nextActive: boolean) => Promise<void>;
  onOpenMemberSheet?: (snap: SharedCharacterSnapshot) => void;
  onOpenDmWithMember?: (uid: string, displayName: string) => void;
  onOpenFullCampaignTab?: () => void;
  onNotify?: (msg: string) => void;
  onSignIn: () => Promise<void>;
}

export const RightWorkbenchSidebar: React.FC<RightWorkbenchSidebarProps> = ({
  open,
  sticky: controlledSticky,
  onStickyChange,
  wideDrawer: controlledWideDrawer,
  onWideDrawerChange,
  topOffsetPx = 0,
  activePanel,
  showPartyQuickTab,
  onSelectPanel,
  onClose,
  user,
  knownPeers,
  initialPeerUid,
  activePartyCode,
  activePartyMeta,
  availableParties = [],
  onSelectPartyCode,
  blockedUids = [],
  friendRequests = [],
  partyInvites = [],
  onAcceptPartyInvite,
  campaignPanelNode,
  partyMembers,
  partyPresence,
  partyChatMessages,
  actionRequests,
  unreadDmCount,
  unreadPartyChatCount,
  unreadMentionCount = 0,
  isMyCombatTurn = false,
  pendingRequestsCount,
  onApproveActionRequest,
  onDeclineActionRequest,
  onUndoActionRequest,
  onToggleCampaignActive,
  onOpenMemberSheet,
  onOpenDmWithMember,
  onOpenFullCampaignTab,
  onNotify,
  onSignIn,
}) => {
  const [internalWideDrawer, setInternalWideDrawer] = useState(false);
  const [internalSticky, setInternalSticky] = useState(false);
  const wideDrawer = controlledWideDrawer !== undefined ? controlledWideDrawer : internalWideDrawer;
  const sticky = controlledSticky !== undefined ? controlledSticky : internalSticky;
  const setWideDrawer = (updater: boolean | ((prev: boolean) => boolean)) => {
    const next = typeof updater === 'function' ? updater(wideDrawer) : updater;
    if (controlledWideDrawer === undefined) setInternalWideDrawer(next);
    onWideDrawerChange?.(next);
  };
  const setSticky = (updater: boolean | ((prev: boolean) => boolean)) => {
    const next = typeof updater === 'function' ? updater(sticky) : updater;
    if (controlledSticky === undefined) setInternalSticky(next);
    onStickyChange?.(next);
  };
  const sidebarContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open || sticky) return;
    const handleOutsideMouseDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (sidebarContainerRef.current?.contains(target)) return;
      if (target.closest('[data-keep-sidebar-open="true"]')) return;
      if (wideDrawer) {
        setWideDrawer(false);
      } else {
        onClose();
      }
    };
    document.addEventListener('mousedown', handleOutsideMouseDown);
    return () => document.removeEventListener('mousedown', handleOutsideMouseDown);
  }, [open, sticky, wideDrawer, onClose]);

  const showPartyTab = showPartyQuickTab || Boolean(campaignPanelNode);
  const effectivePanel: SidebarPanelId =
    !showPartyTab && activePanel === 'party' ? 'dm' : activePanel;

  const [profileTarget, setProfileTarget] = useState<UserProfileTarget | null>(null);

  const parsedMembers = useMemo(() => {
    return partyMembers.map((snap) => {
      const ch = parseSharedCharacterPayload(snap);
      const dmg = ch ? computeMemberDamageSummary(ch) : null;
      return { snap, ch, dmg };
    });
  }, [partyMembers]);

  const pullTabs: {
    id: SidebarPanelId;
    label: string;
    icon: React.ReactNode;
    badge: number;
    badgeText?: string;
    badgeAccent?: 'danger' | 'amber' | 'emerald';
    show: boolean;
  }[] = [
    {
      id: 'party',
      label: 'Party',
      icon: <Users className="w-3.5 h-3.5" />,
      badge: isMyCombatTurn ? 1 : 0,
      badgeText: isMyCombatTurn ? '!' : undefined,
      badgeAccent: 'emerald',
      show: showPartyTab,
    },
    {
      id: 'dm',
      label: 'DMs',
      icon: <MessageSquare className="w-3.5 h-3.5" />,
      badge: unreadDmCount,
      badgeAccent: 'danger',
      show: true,
    },
    {
      id: 'party_chat',
      label: 'Chat',
      icon: <Radio className="w-3.5 h-3.5" />,
      badge: unreadMentionCount > 0 ? unreadMentionCount : unreadPartyChatCount,
      badgeText: unreadMentionCount > 0 ? `@${unreadMentionCount > 9 ? '9+' : unreadMentionCount}` : undefined,
      badgeAccent: unreadMentionCount > 0 ? 'amber' : 'danger',
      show: true,
    },
    {
      id: 'requests',
      label: 'Req',
      icon: <Bell className="w-3.5 h-3.5" />,
      badge: pendingRequestsCount,
      badgeAccent: 'danger',
      show: true,
    },
  ];

  const commsTabForPanel: CommsTab =
    effectivePanel === 'party_chat'
      ? 'party'
      : effectivePanel === 'requests'
        ? 'requests'
        : 'dm';

  const resolvedCampaignNode =
    typeof campaignPanelNode === 'function' ? campaignPanelNode(wideDrawer) : campaignPanelNode;

  const drawerControls = (
    <>
      <button
        type="button"
        onClick={() => setSticky((v) => !v)}
        title={sticky ? 'Sticky ON — click to allow outside clicks to collapse sidebar' : 'Pin sidebar (Sticky) so outside clicks do not collapse it'}
        className={`inline-flex items-center gap-1 px-1.5 py-0.5 text-[10.5px] font-semibold border cursor-pointer ${
          sticky
            ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
            : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-muted)] hover:text-[var(--ink-main)] hover:border-[var(--accent)]'
        }`}
      >
        {sticky ? <Pin className="w-3 h-3" /> : <PinOff className="w-3 h-3" />}
        <span>{sticky ? 'Sticky' : 'Pin'}</span>
      </button>
      <button
        type="button"
        onClick={() => setWideDrawer((v) => !v)}
        title={wideDrawer ? 'Switch to Compact sidebar width' : 'Switch to Wide sidebar width'}
        className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10.5px] font-semibold border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-muted)] hover:text-[var(--ink-main)] hover:border-[var(--accent)] cursor-pointer"
      >
        {wideDrawer ? <Minimize2 className="w-3 h-3" /> : <Maximize2 className="w-3 h-3" />}
        <span>{wideDrawer ? 'Compact' : 'Wide'}</span>
      </button>
    </>
  );

  return (
    <div
      ref={sidebarContainerRef}
      style={{ top: `${Math.max(0, topOffsetPx)}px` }}
      className="fixed right-0 bottom-0 z-30 flex items-stretch pointer-events-none"
      aria-label="Workbench Comms and Party Sidebar"
    >
      {/* Slim Non-Overlapping Vertical Edge Pull-Tabs */}
      <div
        data-prevent-scroll-chain="true"
        className="flex flex-col justify-start pt-2 gap-1 pointer-events-auto"
      >
        {pullTabs
          .filter((t) => t.show)
          .map((tab) => {
            const isActive = open && effectivePanel === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  if (isActive) {
                    onClose();
                  } else {
                    onSelectPanel(tab.id);
                  }
                }}
                title={isActive ? `Collapse ${tab.label}` : `Open ${tab.label}`}
                className={`relative w-6 py-2 px-0.5 border border-r-0 flex flex-col items-center justify-center gap-1 cursor-pointer transition-colors shadow-sm ${
                  isActive
                    ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)] font-bold'
                    : 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-muted)] hover:text-[var(--ink-main)] hover:bg-[var(--bg-well)]'
                }`}
              >
                <span className="scale-90">{tab.icon}</span>
                <span
                  className="text-[8.5px] font-semibold uppercase tracking-wider leading-none"
                  style={{ writingMode: 'vertical-rl' }}
                >
                  {tab.label}
                </span>
                {tab.badge > 0 && (
                  <span
                    className={`absolute -top-1.5 -left-1.5 min-w-[15px] h-[15px] px-1 rounded-full text-white text-[9px] font-mono-num font-bold flex items-center justify-center shadow ${
                      tab.badgeAccent === 'amber'
                        ? 'bg-amber-600'
                        : tab.badgeAccent === 'emerald'
                          ? 'bg-emerald-600 animate-pulse'
                          : 'bg-[var(--danger)]'
                    }`}
                  >
                    {tab.badgeText || (tab.badge > 99 ? '99+' : tab.badge)}
                  </span>
                )}
              </button>
            );
          })}
      </div>

      {/* Collapsible Drawer Body */}
      {open && (
        <aside
          data-prevent-scroll-chain="true"
          className={`${
            wideDrawer
              ? sticky
                ? 'w-[calc(100vw-2rem)] sm:w-[min(700px,58vw)] lg:w-[min(780px,58vw)] max-w-[calc(100vw-2rem)]'
                : 'w-[calc(100vw-2rem)] sm:w-[700px] lg:w-[780px] max-w-[calc(100vw-2rem)]'
              : sticky
                ? 'w-[340px] sm:w-[min(400px,52vw)] max-w-[calc(100vw-2rem)]'
                : 'w-[340px] sm:w-[400px] max-w-[calc(100vw-2rem)]'
          } h-full min-w-0 overflow-x-hidden overscroll-contain border-l-2 border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-main)] shadow-2xl flex flex-col pointer-events-auto transition-[width] duration-150`}
        >
          {effectivePanel === 'party' ? (
            <>
              <div className="px-3 py-2 border-b border-[var(--border-strong)] bg-[var(--bg-well)] flex items-center justify-between gap-2 shrink-0 min-w-0">
                <div className="flex items-center gap-1.5 min-w-0">
                  <Users className="w-4 h-4 text-[var(--accent)] shrink-0" />
                  <h2 className="text-xs font-bold truncate">
                    {activePartyMeta ? activePartyMeta.name : 'Campaign & Party'}
                  </h2>
                  {activePartyMeta?.campaignActive && (
                    <span className="px-1 py-0 text-[9.5px] font-mono-num font-bold border border-emerald-600/50 bg-emerald-600/15 text-emerald-700 dark:text-emerald-300 shrink-0">
                      LIVE
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {drawerControls}
                  {onOpenFullCampaignTab && (
                    <button
                      type="button"
                      onClick={onOpenFullCampaignTab}
                      title="Open Full Campaign / GM Workspace"
                      className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10.5px] font-semibold border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--accent-sec)] hover:border-[var(--accent-sec)] cursor-pointer"
                    >
                      <ExternalLink className="w-3 h-3" />
                      Full Tab
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Collapse sidebar"
                    className="p-1 text-[var(--ink-muted)] hover:text-[var(--ink-main)] cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="flex-1 min-h-0 min-w-0 overflow-y-auto overflow-x-hidden overscroll-contain p-2.5 space-y-2.5 text-xs">
                {resolvedCampaignNode ? (
                  resolvedCampaignNode
                ) : !activePartyCode || !activePartyMeta ? (
                  <div className="border border-dashed border-[var(--border-line)] bg-[var(--bg-canvas)] p-4 text-center space-y-2">
                    <p className="text-[11px] text-[var(--ink-muted)]">
                      No active Party selected. Open the Campaign / GM workspace to create or join a Party.
                    </p>
                    {onOpenFullCampaignTab && (
                      <button
                        type="button"
                        onClick={onOpenFullCampaignTab}
                        className="px-3 py-1.5 text-[11px] font-semibold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer"
                      >
                        Open Campaign / GM Tab
                      </button>
                    )}
                  </div>
                ) : (
                  <>
                    {/* Quick Session Toggle */}
                    <div className="border border-[var(--border-line)] bg-[var(--bg-canvas)] p-2 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[10.5px] font-mono-num text-[var(--ink-muted)]">
                          Code: <strong className="text-[var(--ink-main)]">{activePartyMeta.id}</strong> ·{' '}
                          {parsedMembers.length} member{parsedMembers.length === 1 ? '' : 's'}
                        </div>
                        <div className="text-[10px] text-[var(--ink-muted)]">
                          {activePartyMeta.campaignActive
                            ? 'Activity & Dice Log recording live'
                            : 'Session idle — start to record log'}
                        </div>
                      </div>
                      {user && onToggleCampaignActive && (
                        <button
                          type="button"
                          onClick={() => void onToggleCampaignActive(!activePartyMeta.campaignActive)}
                          className={`inline-flex items-center gap-1 px-2 py-1 text-[10.5px] font-bold cursor-pointer shrink-0 ${
                            activePartyMeta.campaignActive
                              ? 'bg-[var(--danger)] text-white'
                              : 'bg-emerald-600 text-white hover:bg-emerald-700'
                          }`}
                        >
                          {activePartyMeta.campaignActive ? (
                            <>
                              <Square className="w-3 h-3" />
                              End
                            </>
                          ) : (
                            <>
                              <Play className="w-3 h-3" />
                              Start
                            </>
                          )}
                        </button>
                      )}
                    </div>

                    {/* Teammate Quick Cards */}
                    {parsedMembers.length === 0 ? (
                      <div className="text-[11px] text-[var(--ink-muted)] text-center py-4">
                        No characters linked to this party yet.
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {parsedMembers.map(({ snap, ch, dmg }) => {
                          const isMe = user?.uid === snap.ownerId;
                          return (
                            <div
                              key={snap.id}
                              className="border border-[var(--border-line)] bg-[var(--bg-canvas)] p-2 space-y-1.5"
                            >
                              <div className="flex items-start gap-2">
                                <div className="w-11 h-11 bg-[var(--bg-well)] border border-[var(--border-line)] flex items-center justify-center overflow-hidden shrink-0">
                                  <CharacterPortrait
                                    character={ch}
                                    cloudScope={
                                      activePartyCode
                                        ? {
                                            kind: 'party_member',
                                            partyCode: activePartyCode,
                                            uid: snap.ownerId,
                                            charId: snap.id,
                                          }
                                        : undefined
                                    }
                                    fallbackScope={
                                      isMe && user?.uid
                                        ? { kind: 'user', uid: user.uid, charId: snap.id }
                                        : undefined
                                    }
                                    alt={snap.name || 'Operative'}
                                    className="w-full h-full object-contain bg-[var(--bg-well)]"
                                    fallback={
                                      <span className="font-mono-num text-xs font-bold text-[var(--ink-muted)]">
                                        {(snap.name || 'OP').slice(0, 2).toUpperCase()}
                                      </span>
                                    }
                                  />
                                </div>
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center justify-between gap-1">
                                    <span className="font-bold text-[var(--ink-main)] truncate">
                                      {snap.name || 'Unnamed Operative'}
                                    </span>
                                    <PresenceStatusBadge
                                      charId={snap.id}
                                      ownerId={snap.ownerId}
                                      privacy={snap.presencePrivacy}
                                      presence={partyPresence}
                                    />
                                  </div>
                                  <div className="flex items-center gap-1 text-[10.5px] text-[var(--ink-muted)] min-w-0 mt-0.5">
                                    <UserAvatarBadge
                                      uid={snap.ownerId}
                                      displayName={snap.ownerName}
                                      size="xs"
                                      onClick={() =>
                                        setProfileTarget({ uid: snap.ownerId, displayName: snap.ownerName })
                                      }
                                    />
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setProfileTarget({ uid: snap.ownerId, displayName: snap.ownerName })
                                      }
                                      title="View player profile & add friend"
                                      className="truncate hover:text-[var(--accent)] hover:underline cursor-pointer"
                                    >
                                      {snap.ownerName}
                                    </button>
                                    {snap.occupation && (
                                      <span className="truncate">· {snap.occupation}</span>
                                    )}
                                  </div>
                                  {dmg && (
                                    <div className="flex flex-wrap items-center gap-1.5 mt-1 text-[10px] font-mono-num">
                                      <span
                                        className={`inline-flex items-center gap-0.5 px-1 border ${
                                          dmg.totalLt > 0 || dmg.maxImp > 0
                                            ? 'border-[var(--danger)]/60 bg-[var(--danger-soft)] text-[var(--danger)] font-bold'
                                            : dmg.totalNl > 0
                                              ? 'border-[var(--warn)]/60 bg-[var(--warn-soft)] text-[var(--warn)] font-semibold'
                                              : 'border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-muted)]'
                                        }`}
                                      >
                                        <HeartPulse className="w-2.5 h-2.5" />
                                        NL {dmg.totalNl} · LT {dmg.totalLt} · Imp {dmg.maxImp}
                                      </span>
                                      {dmg.activeBleeders > 0 && (
                                        <span className="px-1 border border-[var(--danger)] bg-[var(--danger)] text-white font-bold">
                                          BLEED ×{dmg.activeBleeders}
                                        </span>
                                      )}
                                    </div>
                                  )}
                                </div>
                              </div>
                              <div className="flex items-center justify-end gap-1 pt-1 border-t border-[var(--border-line)]">
                                {onOpenMemberSheet && (
                                  <button
                                    type="button"
                                    onClick={() => onOpenMemberSheet(snap)}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 text-[10.5px] font-semibold border border-[var(--border-line)] bg-[var(--bg-surface)] hover:border-[var(--accent)] cursor-pointer"
                                  >
                                    <Eye className="w-3 h-3" />
                                    Sheet
                                  </button>
                                )}
                                {!isMe && onOpenDmWithMember && (
                                  <button
                                    type="button"
                                    onClick={() => onOpenDmWithMember(snap.ownerId, snap.ownerName)}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 text-[10.5px] font-semibold border border-[var(--accent-sec)] bg-[var(--accent-sec-soft)] text-[var(--accent-sec)] hover:bg-[var(--accent-sec)] hover:text-white cursor-pointer"
                                  >
                                    <MessageSquare className="w-3 h-3" />
                                    DM
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </>
                )}
              </div>
            </>
          ) : (
            <div className="flex-1 min-h-0 flex flex-col">
              <DirectMessagesModal
                open
                embedded
                user={user}
                knownPeers={knownPeers}
                initialPeerUid={initialPeerUid}
                initialTab={commsTabForPanel}
                onTabChange={(nextTab) => {
                  if (nextTab === 'dm') onSelectPanel('dm');
                  else if (nextTab === 'party') onSelectPanel('party_chat');
                  else onSelectPanel('requests');
                }}
                activePartyCode={activePartyCode}
                activePartyName={activePartyMeta?.name}
                activePartyOwnerId={activePartyMeta?.ownerId || null}
                availableParties={availableParties}
                onSelectPartyCode={onSelectPartyCode}
                blockedUids={blockedUids}
                incomingFriendReqs={friendRequests}
                incomingPartyInvites={partyInvites}
                onAcceptPartyInvite={onAcceptPartyInvite}
                partyChatMessages={partyChatMessages}
                partyMembers={partyMembers}
                onOpenMemberSheet={onOpenMemberSheet}
                actionRequests={actionRequests}
                onApproveActionRequest={onApproveActionRequest}
                onDeclineActionRequest={onDeclineActionRequest}
                onUndoActionRequest={onUndoActionRequest}
                headerExtraControls={
                  <>
                    {drawerControls}
                    <button
                      type="button"
                      onClick={onClose}
                      aria-label="Collapse sidebar"
                      className="p-1 text-[var(--ink-muted)] hover:text-[var(--ink-main)] cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </>
                }
                onNotify={onNotify}
                onClose={onClose}
                onSignIn={onSignIn}
              />
            </div>
          )}
        </aside>
      )}
      <UserProfilePopoverModal
        target={profileTarget}
        currentUid={user?.uid || null}
        currentDisplayName={user?.displayName || user?.email?.split('@')[0] || 'Player'}
        friendRequests={friendRequests}
        partyCode={activePartyCode}
        partyMembers={partyMembers}
        onClose={() => setProfileTarget(null)}
        onOpenDm={onOpenDmWithMember}
        onOpenMemberSheet={onOpenMemberSheet}
        onNotify={onNotify}
      />
    </div>
  );
};
