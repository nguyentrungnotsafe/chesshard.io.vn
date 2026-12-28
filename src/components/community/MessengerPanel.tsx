import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Loader2, Lock, MessageSquare, Send } from 'lucide-react';
import type { DirectChatMessage, DirectChatThread, FriendSummary } from '../../types/chess';
import {
  markDirectChatRead,
  sendDirectMessage,
  subscribeToDirectMessages,
} from '../../services/community';
import { formatRelativeTimeVi } from '../../utils/communityMedia';
import { getCountryFlag } from '../../utils/country';
import { UserAvatar } from './UserAvatar';

interface MessengerPanelProps {
  myUid: string;
  friends: FriendSummary[];
  threads: DirectChatThread[];
  selectedFriendUid: string | null;
  onSelectFriend: (uid: string | null) => void;
  onGoToFindFriends: () => void;
  showToast: (msg: string, type?: 'info' | 'success' | 'error') => void;
}

export const MessengerPanel: React.FC<MessengerPanelProps> = ({
  myUid,
  friends,
  threads,
  selectedFriendUid,
  onSelectFriend,
  onGoToFindFriends,
  showToast,
}) => {
  const [messages, setMessages] = useState<DirectChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const threadByPairId = useMemo(() => {
    const map = new Map<string, DirectChatThread>();
    threads.forEach((t) => map.set(t.pairId, t));
    return map;
  }, [threads]);

  // Sort friends by most recent message first, then alphabetical
  const sortedFriends = useMemo(() => {
    return [...friends].sort((a, b) => {
      const ta = threadByPairId.get(a.pairId)?.lastMessageAt ?? 0;
      const tb = threadByPairId.get(b.pairId)?.lastMessageAt ?? 0;
      if (ta !== tb) return tb - ta;
      return a.displayName.localeCompare(b.displayName, 'vi');
    });
  }, [friends, threadByPairId]);

  const activeFriend = useMemo(
    () => friends.find((f) => f.uid === selectedFriendUid) ?? null,
    [friends, selectedFriendUid],
  );
  const activeThread = activeFriend ? threadByPairId.get(activeFriend.pairId) : undefined;

  useEffect(() => {
    if (!activeFriend) {
      setMessages([]);
      return;
    }
    setLoadingMsgs(true);
    const unsub = subscribeToDirectMessages(
      activeFriend.pairId,
      (list) => {
        setMessages(list);
        setLoadingMsgs(false);
      },
      () => {
        setLoadingMsgs(false);
      },
    );
    if (activeThread) {
      void markDirectChatRead(activeFriend.pairId, myUid, activeThread.userA);
    }
    return () => unsub();
  }, [activeFriend?.pairId, myUid, activeThread?.userA]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages.length]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeFriend) return;
    const clean = draft.trim();
    if (!clean || sending) return;
    setSending(true);
    try {
      await sendDirectMessage({
        myUid,
        friendUid: activeFriend.uid,
        text: clean,
      });
      setDraft('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Không thể gửi tin nhắn.', 'error');
    } finally {
      setSending(false);
    }
  };

  if (friends.length === 0) {
    return (
      <div className="ch-card p-8 text-center space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-[#1D72F3]/15 border border-[#4092FF]/30 flex items-center justify-center mx-auto">
          <Lock className="w-5 h-5 text-[#6BB0FF]" />
        </div>
        <div className="space-y-1.5 max-w-md mx-auto">
          <h2 className="text-lg font-bold text-[#F8FAFC]">Nhắn tin chỉ dành cho bạn bè</h2>
          <p className="text-xs sm:text-sm text-[#848E9E] leading-relaxed">
            Để bảo vệ riêng tư, bạn chỉ có thể nhắn tin với những người đã xác nhận kết bạn. Hãy tìm kiếm @username để kết bạn trước!
          </p>
        </div>
        <button
          type="button"
          onClick={onGoToFindFriends}
          className="ch-btn-primary rounded-xl px-5 py-2.5 text-xs sm:text-sm font-semibold cursor-pointer"
        >
          Tìm & kết bạn ngay
        </button>
      </div>
    );
  }

  return (
    <div className="ch-card overflow-hidden grid grid-cols-1 md:grid-cols-[280px_1fr] min-h-[500px] max-h-[72vh]">
      {/* Friend Conversations List */}
      <div
        className={`border-b md:border-b-0 md:border-r border-white/[0.08] flex flex-col bg-[#080C14]/70 ${
          activeFriend ? 'hidden md:flex' : 'flex'
        }`}
      >
        <div className="px-4 py-3 border-b border-white/[0.08] flex items-center justify-between">
          <h2 className="text-sm font-bold text-[#F8FAFC] flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-[#6BB0FF]" />
            Tin nhắn bạn bè
          </h2>
          <span className="text-[11px] text-[#64748B] tabular-nums">{friends.length}</span>
        </div>

        <div className="flex-1 overflow-y-auto ch-scroll divide-y divide-white/[0.04]">
          {sortedFriends.map((f) => {
            const thread = threadByPairId.get(f.pairId);
            const isSelected = activeFriend?.uid === f.uid;
            const myLastRead = thread
              ? thread.userA === myUid
                ? thread.lastReadA
                : thread.lastReadB
              : 0;
            const isUnread = Boolean(
              thread &&
                thread.lastMessageSenderId !== myUid &&
                thread.lastMessageAt > myLastRead &&
                !isSelected,
            );

            return (
              <button
                key={f.pairId}
                type="button"
                onClick={() => onSelectFriend(f.uid)}
                className={`w-full text-left px-3.5 py-3 flex items-center gap-3 transition-colors cursor-pointer ${
                  isSelected ? 'bg-[#1D72F3]/18' : 'hover:bg-white/[0.04]'
                }`}
              >
                <div className="relative shrink-0">
                  <UserAvatar photoURL={f.photoURL} name={f.displayName} size="sm" />
                  {isUnread && (
                    <span className="w-2.5 h-2.5 rounded-full bg-[#4092FF] ring-2 ring-[#080C14] absolute -top-0.5 -right-0.5" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1.5">
                    <p className={`text-sm truncate ${isUnread ? 'font-bold text-white' : 'font-medium text-[#E2E8F0]'}`}>
                      {f.displayName} <span className="text-[11px]">{getCountryFlag(f.country)}</span>
                    </p>
                    {thread && (
                      <span className="text-[10.5px] text-[#64748B] shrink-0">
                        {formatRelativeTimeVi(thread.lastMessageAt)}
                      </span>
                    )}
                  </div>
                  <p className={`text-xs truncate mt-0.5 ${isUnread ? 'text-[#CFE4FF] font-medium' : 'text-[#64748B]'}`}>
                    {thread
                      ? `${thread.lastMessageSenderId === myUid ? 'Bạn: ' : ''}${thread.lastMessageText}`
                      : `@${f.username} · Bắt đầu trò chuyện`}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Chat Pane */}
      <div className={`flex flex-col min-h-[420px] ${!activeFriend ? 'hidden md:flex' : 'flex'}`}>
        {!activeFriend ? (
          <div className="flex-1 flex flex-col items-center justify-center p-6 text-center space-y-2 text-[#64748B]">
            <MessageSquare className="w-8 h-8 opacity-60" />
            <p className="text-sm font-medium text-[#94A3B8]">Chọn một người bạn để nhắn tin</p>
            <p className="text-xs">Chỉ những người đã kết bạn mới xuất hiện trong danh sách này.</p>
          </div>
        ) : (
          <>
            {/* Chat header */}
            <div className="px-4 py-3 border-b border-white/[0.08] flex items-center gap-3 bg-[#0A0F1A]">
              <button
                type="button"
                onClick={() => onSelectFriend(null)}
                aria-label="Quay lại danh sách"
                className="md:hidden p-1.5 rounded-lg text-[#94A3B8] hover:text-white hover:bg-white/[0.06] cursor-pointer"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <UserAvatar photoURL={activeFriend.photoURL} name={activeFriend.displayName} size="sm" />
              <div className="min-w-0">
                <p className="text-sm font-bold text-[#F8FAFC] truncate flex items-center gap-1.5">
                  <span>{activeFriend.displayName}</span>
                  <span className="text-xs">{getCountryFlag(activeFriend.country)}</span>
                </p>
                <p className="text-[11px] text-[#34D399]">Bạn bè · @{activeFriend.username}</p>
              </div>
            </div>

            {/* Messages list */}
            <div className="flex-1 overflow-y-auto ch-scroll p-4 space-y-2.5 bg-[#070B12]">
              {loadingMsgs ? (
                <div className="flex items-center justify-center py-8 text-xs text-[#64748B] gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Đang tải tin nhắn...
                </div>
              ) : messages.length === 0 ? (
                <p className="text-xs text-[#64748B] text-center py-8">
                  Hãy gửi lời chào đầu tiên đến {activeFriend.displayName}!
                </p>
              ) : (
                messages.map((m) => {
                  const mine = m.senderId === myUid;
                  return (
                    <div key={m.id} className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
                      <div
                        className={`max-w-[82%] sm:max-w-[70%] rounded-2xl px-3.5 py-2 text-[13.5px] leading-relaxed whitespace-pre-wrap break-words ${
                          mine
                            ? 'bg-[#1D72F3] text-white rounded-br-sm'
                            : 'bg-[#151D2E] text-[#E2E8F0] border border-white/[0.06] rounded-bl-sm'
                        }`}
                      >
                        {m.text}
                      </div>
                      <span className="text-[10px] text-[#5B6474] mt-0.5 px-1">
                        {formatRelativeTimeVi(m.createdAt)}
                      </span>
                    </div>
                  );
                })
              )}
              <div ref={bottomRef} />
            </div>

            {/* Message input */}
            <form onSubmit={handleSend} className="p-3 border-t border-white/[0.08] bg-[#0A0F1A] flex items-center gap-2">
              <input
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                maxLength={1000}
                placeholder={`Nhắn cho ${activeFriend.displayName}...`}
                className="flex-1 rounded-full bg-[#0B1120] border border-[#1E293B] focus:border-[#4092FF] focus:outline-none px-4 py-2.5 text-sm text-[#F8FAFC] min-h-[42px]"
              />
              <button
                type="submit"
                disabled={sending || !draft.trim()}
                aria-label="Gửi tin nhắn"
                className="w-10 h-10 rounded-full bg-[#1D72F3] hover:bg-[#3B82F6] text-white flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-40"
              >
                {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
};
