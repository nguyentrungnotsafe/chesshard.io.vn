import React, { useMemo, useState } from 'react';
import {
  Check,
  Loader2,
  MessageSquare,
  Search,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type { FriendRequestDoc, FriendSummary, PublicProfile } from '../../types/chess';
import {
  acceptFriendRequest,
  cancelOrDeclineFriendRequest,
  removeFriend,
  searchUsersByUsername,
  sendFriendRequest,
} from '../../services/community';
import { formatRelativeTimeVi } from '../../utils/communityMedia';
import { getCountryFlag, getCountryLabel } from '../../utils/country';
import { UserAvatar } from './UserAvatar';

interface FriendsPanelProps {
  currentProfile: PublicProfile;
  friends: FriendSummary[];
  incomingRequests: FriendRequestDoc[];
  outgoingRequests: FriendRequestDoc[];
  onStartChat: (friendUid: string) => void;
  showToast: (msg: string, type?: 'info' | 'success' | 'error') => void;
}

export const FriendsPanel: React.FC<FriendsPanelProps> = ({
  currentProfile,
  friends,
  incomingRequests,
  outgoingRequests,
  onStartChat,
  showToast,
}) => {
  const [queryText, setQueryText] = useState('');
  const [searching, setSearching] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [results, setResults] = useState<PublicProfile[]>([]);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [confirmUnfriendPair, setConfirmUnfriendPair] = useState<string | null>(null);

  const friendUidSet = useMemo(() => new Set(friends.map((f) => f.uid)), [friends]);
  const incomingByFromUid = useMemo(() => {
    const map = new Map<string, FriendRequestDoc>();
    incomingRequests.forEach((r) => map.set(r.fromUid, r));
    return map;
  }, [incomingRequests]);
  const outgoingByToUid = useMemo(() => {
    const map = new Map<string, FriendRequestDoc>();
    outgoingRequests.forEach((r) => map.set(r.toUid, r));
    return map;
  }, [outgoingRequests]);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = queryText.trim();
    if (!clean) return;
    setSearching(true);
    setHasSearched(true);
    try {
      const found = await searchUsersByUsername(clean, currentProfile.uid);
      setResults(found);
    } catch {
      showToast('Không thể tìm kiếm người dùng lúc này.', 'error');
    } finally {
      setSearching(false);
    }
  };

  const handleSendRequest = async (target: PublicProfile) => {
    setBusyKey(`send_${target.uid}`);
    try {
      await sendFriendRequest(currentProfile, target);
      showToast(`Đã gửi lời mời kết bạn tới @${target.username}!`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Không thể gửi lời mời kết bạn.', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  const handleAccept = async (req: FriendRequestDoc) => {
    setBusyKey(`acc_${req.pairId}`);
    try {
      await acceptFriendRequest(currentProfile, req);
      showToast(`Bạn và ${req.fromDisplayName} đã trở thành bạn bè!`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Không thể chấp nhận lời mời.', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  const handleCancelOrDecline = async (pairId: string, label: string) => {
    setBusyKey(`del_${pairId}`);
    try {
      await cancelOrDeclineFriendRequest(pairId);
      showToast(label, 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Không thể thao tác.', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  const handleUnfriend = async (pairId: string, name: string) => {
    setBusyKey(`unf_${pairId}`);
    try {
      await removeFriend(pairId);
      showToast(`Đã hủy kết bạn với ${name}.`, 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Không thể hủy kết bạn.', 'error');
    } finally {
      setBusyKey(null);
      setConfirmUnfriendPair(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Facebook-style Username Search */}
      <div className="rounded-2xl bg-[#0D1320]/90 border border-white/[0.07] p-4 sm:p-6 space-y-4">
        <div className="space-y-1">
          <h2 className="text-base sm:text-lg font-semibold text-[#F4F2EE] flex items-center gap-2">
            <Search className="w-4 h-4 text-[#6BB0FF]" />
            Tìm kiếm & kết bạn theo @username
          </h2>
          <p className="text-xs text-[#8B95A6]">
            Nhập chính xác tên người dùng (@username) hoặc tên hiển thị để tìm và gửi lời mời kết bạn.
          </p>
        </div>

        <form onSubmit={handleSearch} className="flex gap-2">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder="Ví dụ: @nguyentrung hoặc hoàng tuấn..."
              className="w-full rounded-xl bg-[#080D17] border border-white/[0.08] focus:border-[#4092FF]/70 focus:outline-none pl-10 pr-3 py-2.5 text-[15px] sm:text-sm text-[#F4F2EE] min-h-[44px] transition-colors"
            />
          </div>
          <button
            type="submit"
            disabled={searching || !queryText.trim()}
            className="ch-btn-primary rounded-xl px-4 sm:px-5 py-2.5 text-xs sm:text-sm font-semibold whitespace-nowrap min-h-[44px] inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 shrink-0"
          >
            {searching ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Tìm kiếm'}
          </button>
        </form>

        {hasSearched && (
          <div className="space-y-2.5 pt-1">
            {results.length === 0 ? (
              <p className="text-xs text-[#6E7A8D] text-center py-5 bg-[#080D17] rounded-xl border border-white/[0.06]">
                Không tìm thấy kỳ thủ nào khớp với "{queryText.trim()}".
              </p>
            ) : (
              results.map((u) => {
                const isFriend = friendUidSet.has(u.uid);
                const inc = incomingByFromUid.get(u.uid);
                const out = outgoingByToUid.get(u.uid);
                return (
                  <div
                    key={u.uid}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl bg-[#080D17] border border-white/[0.06] p-3.5"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <UserAvatar photoURL={u.photoURL} name={u.displayName} size="md" />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#F8FAFC] flex items-center gap-1.5 flex-wrap">
                          <span className="truncate">{u.displayName}</span>
                          <span className="text-xs" title={getCountryLabel(u.country)}>
                            {getCountryFlag(u.country)}
                          </span>
                        </p>
                        <p className="text-xs text-[#7D8696] truncate">
                          @{u.username} · {u.rating} ELO
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 flex-wrap">
                      {isFriend ? (
                        <button
                          type="button"
                          onClick={() => onStartChat(u.uid)}
                          className="ch-btn-primary rounded-lg px-3.5 min-h-[40px] py-2 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <MessageSquare className="w-3.5 h-3.5" />
                          Nhắn tin
                        </button>
                      ) : inc ? (
                        <>
                          <button
                            type="button"
                            disabled={busyKey === `acc_${inc.pairId}`}
                            onClick={() => handleAccept(inc)}
                            className="ch-btn-primary rounded-lg px-3 min-h-[40px] py-2 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                          >
                            <Check className="w-3.5 h-3.5" />
                            Chấp nhận
                          </button>
                          <button
                            type="button"
                            disabled={busyKey === `del_${inc.pairId}`}
                            onClick={() => handleCancelOrDecline(inc.pairId, 'Đã từ chối lời mời.')}
                            className="ch-btn-ghost rounded-lg px-3 min-h-[40px] py-2 text-xs font-medium cursor-pointer disabled:opacity-50"
                          >
                            Từ chối
                          </button>
                        </>
                      ) : out ? (
                        <button
                          type="button"
                          disabled={busyKey === `del_${out.pairId}`}
                          onClick={() => handleCancelOrDecline(out.pairId, 'Đã hủy lời mời kết bạn.')}
                          className="ch-btn-ghost rounded-lg px-3.5 min-h-[40px] py-2 text-xs font-medium inline-flex items-center gap-1.5 text-[#E4D1A1] cursor-pointer disabled:opacity-50"
                        >
                          <X className="w-3.5 h-3.5" />
                          Hủy lời mời
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={busyKey === `send_${u.uid}`}
                          onClick={() => handleSendRequest(u)}
                          className="ch-btn-primary rounded-lg px-3.5 min-h-[40px] py-2 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          {busyKey === `send_${u.uid}` ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <UserPlus className="w-3.5 h-3.5" />
                          )}
                          Kết bạn
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>

      {/* Incoming Friend Requests */}
      <div className="rounded-2xl bg-[#0D1320]/90 border border-white/[0.07] p-4 sm:p-6 space-y-3.5">
        <h2 className="text-base font-semibold text-[#F4F2EE] flex items-center gap-2">
          <UserPlus className="w-4 h-4 text-[#CBB47E]" />
          Lời mời kết bạn ({incomingRequests.length})
        </h2>

        {incomingRequests.length === 0 ? (
          <p className="text-xs text-[#6E7A8D] py-2">
            Bạn chưa có lời mời kết bạn mới nào.
          </p>
        ) : (
          <div className="space-y-2.5">
            {incomingRequests.map((req) => (
              <div
                key={req.pairId}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl bg-[#080D17] border border-[#CBB47E]/25 p-3.5"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <UserAvatar photoURL={req.fromPhotoURL} name={req.fromDisplayName} size="md" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#F8FAFC] flex items-center gap-1.5 flex-wrap">
                      <span className="truncate">{req.fromDisplayName}</span>
                      <span className="text-xs">{getCountryFlag(req.fromCountry)}</span>
                    </p>
                    <p className="text-xs text-[#7D8696]">
                      @{req.fromUsername} · {formatRelativeTimeVi(req.createdAt)}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0 flex-wrap">
                  <button
                    type="button"
                    disabled={busyKey === `acc_${req.pairId}`}
                    onClick={() => handleAccept(req)}
                    className="ch-btn-primary rounded-lg px-3.5 min-h-[40px] py-2 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Chấp nhận
                  </button>
                  <button
                    type="button"
                    disabled={busyKey === `del_${req.pairId}`}
                    onClick={() => handleCancelOrDecline(req.pairId, 'Đã từ chối lời mời.')}
                    className="ch-btn-ghost rounded-lg px-3.5 min-h-[40px] py-2 text-xs font-medium cursor-pointer disabled:opacity-50"
                  >
                    Từ chối
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Confirmed Friends List */}
      <div className="rounded-2xl bg-[#0D1320]/90 border border-white/[0.07] p-4 sm:p-6 space-y-3.5">
        <h2 className="text-base font-semibold text-[#F4F2EE] flex items-center gap-2">
          <Users className="w-4 h-4 text-[#34D399]" />
          Bạn bè của bạn ({friends.length})
        </h2>

        {friends.length === 0 ? (
          <p className="text-xs text-[#6E7A8D] py-2">
            Chưa có bạn bè nào. Hãy tìm kiếm @username ở trên để kết bạn và mở khóa Nhắn tin riêng!
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {friends.map((f) => (
              <div
                key={f.pairId}
                className="flex items-center justify-between gap-2.5 rounded-xl bg-[#080D17] border border-white/[0.06] p-3.5"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <UserAvatar photoURL={f.photoURL} name={f.displayName} size="sm" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#F8FAFC] truncate flex items-center gap-1">
                      <span className="truncate">{f.displayName}</span>
                      <span className="text-xs shrink-0">{getCountryFlag(f.country)}</span>
                    </p>
                    <p className="text-[11.5px] text-[#7D8696] truncate">@{f.username}</p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onStartChat(f.uid)}
                    title="Nhắn tin"
                    aria-label={`Nhắn tin cho ${f.displayName}`}
                    className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg bg-[#1D72F3]/15 hover:bg-[#1D72F3]/30 text-[#6BB0FF] border border-[#4092FF]/30 cursor-pointer"
                  >
                    <MessageSquare className="w-4 h-4" />
                  </button>
                  {confirmUnfriendPair === f.pairId ? (
                    <button
                      type="button"
                      disabled={busyKey === `unf_${f.pairId}`}
                      onClick={() => handleUnfriend(f.pairId, f.displayName)}
                      className="px-2.5 min-h-[40px] rounded-lg bg-red-600 text-white text-[11px] font-semibold cursor-pointer"
                    >
                      Xóa
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmUnfriendPair(f.pairId)}
                      title="Hủy kết bạn"
                      aria-label={`Hủy kết bạn với ${f.displayName}`}
                      className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-[#64748B] hover:text-red-400 hover:bg-red-500/10 cursor-pointer"
                    >
                      <UserMinus className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
