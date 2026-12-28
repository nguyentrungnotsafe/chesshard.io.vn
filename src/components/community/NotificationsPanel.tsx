import React, { useState } from 'react';
import {
  Bell,
  Check,
  CheckCheck,
  Heart,
  MessageCircle,
  Repeat2,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import type { CommunityNotification, FriendRequestDoc, PublicProfile } from '../../types/chess';
import {
  acceptFriendRequest,
  cancelOrDeclineFriendRequest,
  markAllNotificationsRead,
  markNotificationRead,
} from '../../services/community';
import { formatRelativeTimeVi } from '../../utils/communityMedia';
import { getCountryFlag } from '../../utils/country';
import { UserAvatar } from './UserAvatar';

interface NotificationsPanelProps {
  currentProfile: PublicProfile;
  notifications: CommunityNotification[];
  incomingRequests: FriendRequestDoc[];
  onOpenPost: (postId: string) => void;
  showToast: (msg: string, type?: 'info' | 'success' | 'error') => void;
}

function NotificationBadgeIcon({ kind }: { kind: CommunityNotification['kind'] }) {
  switch (kind) {
    case 'like':
      return <Heart className="w-3.5 h-3.5 text-[#F87171]" fill="currentColor" />;
    case 'comment':
      return <MessageCircle className="w-3.5 h-3.5 text-[#6BB0FF]" />;
    case 'share':
      return <Repeat2 className="w-3.5 h-3.5 text-[#34D399]" />;
    case 'friend_request':
      return <UserPlus className="w-3.5 h-3.5 text-[#CBB47E]" />;
    case 'friend_accepted':
      return <UserCheck className="w-3.5 h-3.5 text-[#34D399]" />;
  }
}

function describeNotification(n: CommunityNotification): string {
  switch (n.kind) {
    case 'like':
      return `đã thích bài viết "${n.postTitle ?? 'bài viết của bạn'}".`;
    case 'comment':
      return `đã bình luận về "${n.postTitle ?? 'bài viết của bạn'}"${n.preview ? `: "${n.preview}"` : '.'}`;
    case 'share':
      return `đã chia sẻ bài viết "${n.postTitle ?? 'bài viết của bạn'}".`;
    case 'friend_request':
      return 'đã gửi cho bạn một lời mời kết bạn.';
    case 'friend_accepted':
      return 'đã chấp nhận lời mời kết bạn của bạn.';
  }
}

export const NotificationsPanel: React.FC<NotificationsPanelProps> = ({
  currentProfile,
  notifications,
  incomingRequests,
  onOpenPost,
  showToast,
}) => {
  const [busyId, setBusyId] = useState<string | null>(null);
  const unreadIds = notifications.filter((n) => !n.read).map((n) => n.id);

  const handleMarkAll = async () => {
    await markAllNotificationsRead(currentProfile.uid, unreadIds);
    showToast('Đã đánh dấu đọc tất cả thông báo.', 'success');
  };

  const handleAcceptFromNotif = async (notif: CommunityNotification, req: FriendRequestDoc) => {
    setBusyId(notif.id);
    try {
      await acceptFriendRequest(currentProfile, req);
      await markNotificationRead(currentProfile.uid, notif.id);
      showToast(`Bạn và ${req.fromDisplayName} đã là bạn bè!`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Không thể chấp nhận lời mời.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeclineFromNotif = async (notif: CommunityNotification, req: FriendRequestDoc) => {
    setBusyId(notif.id);
    try {
      await cancelOrDeclineFriendRequest(req.pairId);
      await markNotificationRead(currentProfile.uid, notif.id);
      showToast('Đã từ chối lời mời kết bạn.', 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Không thể từ chối lời mời.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="rounded-2xl bg-[#0D1320]/90 border border-white/[0.07] p-4 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base sm:text-lg font-semibold text-[#F4F2EE] flex items-center gap-2">
          <Bell className="w-4 h-4 text-[#6BB0FF]" />
          Thông báo ({unreadIds.length} chưa đọc)
        </h2>
        {unreadIds.length > 0 && (
          <button
            type="button"
            onClick={handleMarkAll}
            className="text-xs font-medium text-[#6BB0FF] hover:text-[#93C5FD] inline-flex items-center gap-1 min-h-[40px] px-2 rounded-lg cursor-pointer"
          >
            <CheckCheck className="w-4 h-4" />
            Đọc tất cả
          </button>
        )}
      </div>

      {notifications.length === 0 ? (
        <div className="py-12 text-center space-y-2 text-[#6E7A8D]">
          <Bell className="w-7 h-7 mx-auto opacity-50" />
          <p className="text-sm">Chưa có thông báo nào.</p>
          <p className="text-xs">Khi có ai thích, bình luận, chia sẻ hoặc gửi lời mời kết bạn sẽ hiện ở đây.</p>
        </div>
      ) : (
        <div className="space-y-2">
          {notifications.map((n) => {
            const matchingReq =
              n.kind === 'friend_request'
                ? incomingRequests.find((r) => r.fromUid === n.actorId)
                : undefined;

            return (
              <div
                key={n.id}
                onClick={() => {
                  if (!n.read) void markNotificationRead(currentProfile.uid, n.id);
                  if (n.postId) onOpenPost(n.postId);
                }}
                className={`rounded-xl p-3.5 border transition-colors flex items-start gap-3 ${
                  n.postId ? 'cursor-pointer' : ''
                } ${
                  n.read
                    ? 'bg-[#080D17] border-white/[0.06] hover:bg-white/[0.025]'
                    : 'bg-[#1D72F3]/10 border-[#4092FF]/30'
                }`}
              >
                <div className="relative shrink-0">
                  <UserAvatar photoURL={n.actorPhotoURL} name={n.actorDisplayName} size="sm" />
                  <span className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-[#0A0E16] border border-white/15 flex items-center justify-center">
                    <NotificationBadgeIcon kind={n.kind} />
                  </span>
                </div>

                <div className="flex-1 min-w-0 space-y-1.5">
                  <p className="text-[13px] text-[#E2E8F0] leading-snug break-words">
                    <strong className="text-white">{n.actorDisplayName}</strong>{' '}
                    <span className="text-xs">{getCountryFlag(n.actorCountry)}</span>{' '}
                    <span className="text-[#94A3B8]">@{n.actorUsername}</span>{' '}
                    {describeNotification(n)}
                  </p>
                  <p className="text-[11px] text-[#64748B] flex items-center gap-2">
                    <span>{formatRelativeTimeVi(n.createdAt)}</span>
                    {!n.read && <span className="text-[#6BB0FF] font-semibold">• Mới</span>}
                  </p>

                  {matchingReq && (
                    <div
                      className="flex flex-wrap items-center gap-2 pt-1"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        disabled={busyId === n.id}
                        onClick={() => handleAcceptFromNotif(n, matchingReq)}
                        className="ch-btn-primary rounded-lg px-3.5 min-h-[40px] py-1.5 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <Check className="w-3.5 h-3.5" />
                        Chấp nhận
                      </button>
                      <button
                        type="button"
                        disabled={busyId === n.id}
                        onClick={() => handleDeclineFromNotif(n, matchingReq)}
                        className="ch-btn-ghost rounded-lg px-3.5 min-h-[40px] py-1.5 text-xs font-medium cursor-pointer disabled:opacity-50"
                      >
                        Từ chối
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
