import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Clock,
  Loader2,
  Lock,
  MessageSquare,
  Send,
  Swords,
  Trophy,
  X,
} from 'lucide-react';
import type {
  DirectChatMessage,
  DirectChatThread,
  FriendSummary,
  PublicProfile,
} from '../../types/chess';
import {
  markDirectChatRead,
  sendDirectMessage,
  subscribeToDirectMessages,
} from '../../services/community';
import { createOnlineRoom } from '../../services/database';
import { TIME_CONTROLS } from '../../utils/constants';
import {
  encodeChessInviteMessage,
  formatRelativeTimeVi,
  parseChessInviteMessage,
} from '../../utils/communityMedia';
import { getCountryFlag } from '../../utils/country';
import { UserAvatar } from './UserAvatar';

interface MessengerPanelProps {
  myUid: string;
  currentProfile: PublicProfile;
  friends: FriendSummary[];
  threads: DirectChatThread[];
  selectedFriendUid: string | null;
  onSelectFriend: (uid: string | null) => void;
  onGoToFindFriends: () => void;
  showToast: (msg: string, type?: 'info' | 'success' | 'error') => void;
}

const INVITE_TIME_IDS = ['1+0', '3+0', '5+0', '10+0', '15+10'];
const INVITE_PRESETS = TIME_CONTROLS.filter((tc) => INVITE_TIME_IDS.includes(tc.id));

function formatThreadPreview(text: string): string {
  const invite = parseChessInviteMessage(text);
  if (invite) {
    return `Lời mời chơi cờ (${invite.label}${invite.ranked ? ' · Xếp hạng' : ''})`;
  }
  return text;
}

export const MessengerPanel: React.FC<MessengerPanelProps> = ({
  myUid,
  currentProfile,
  friends,
  threads,
  selectedFriendUid,
  onSelectFriend,
  onGoToFindFriends,
  showToast,
}) => {
  const navigate = useNavigate();
  const [messages, setMessages] = useState<DirectChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [showInvitePicker, setShowInvitePicker] = useState(false);
  const [inviteTimeId, setInviteTimeId] = useState('5+0');
  const [inviteRanked, setInviteRanked] = useState(false);
  const [sendingInvite, setSendingInvite] = useState(false);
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
    setShowInvitePicker(false);
  }, [activeFriend?.uid]);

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

  const handleSendInvite = async () => {
    if (!activeFriend || sendingInvite) return;
    const preset = INVITE_PRESETS.find((p) => p.id === inviteTimeId) ?? INVITE_PRESETS[2] ?? TIME_CONTROLS[5];
    if (!preset) return;

    setSendingInvite(true);
    try {
      const room = await createOnlineRoom({
        hostId: myUid,
        hostName: currentProfile.displayName,
        hostRating: currentProfile.rating,
        ranked: inviteRanked,
        category: preset.category,
        timeControlId: preset.id,
        timeControlLabel: preset.label,
        initialSeconds: preset.initialSeconds,
        incrementSeconds: preset.incrementSeconds,
      });
      const encoded = encodeChessInviteMessage({
        code: room.code,
        label: preset.label,
        ranked: inviteRanked,
        roomId: room.id,
      });
      await sendDirectMessage({
        myUid,
        friendUid: activeFriend.uid,
        text: encoded,
      });
      setShowInvitePicker(false);
      showToast(`Đã gửi lời mời chơi cờ (${preset.label}) tới ${activeFriend.displayName}!`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Không thể tạo lời mời chơi cờ.', 'error');
    } finally {
      setSendingInvite(false);
    }
  };

  if (friends.length === 0) {
    return (
      <div className="rounded-2xl bg-[#0D1320]/90 border border-white/[0.07] p-8 sm:p-10 text-center space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-[#1D72F3]/12 border border-[#4092FF]/25 flex items-center justify-center mx-auto">
          <Lock className="w-5 h-5 text-[#6BB0FF]" />
        </div>
        <div className="space-y-1.5 max-w-md mx-auto">
          <h2 className="text-lg font-semibold text-[#F4F2EE]">Nhắn tin riêng chỉ dành cho bạn bè</h2>
          <p className="text-xs sm:text-sm text-[#8B95A6] leading-relaxed">
            Để giữ không gian riêng tư và lịch sự, bạn chỉ có thể trò chuyện và gửi lời mời đấu cờ với những người đã kết bạn.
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
    <div className="rounded-2xl bg-[#0D1320]/90 border border-white/[0.07] overflow-hidden grid grid-cols-1 md:grid-cols-[290px_minmax(0,1fr)] h-[calc(100dvh-230px)] min-h-[420px] max-h-[720px] md:h-[620px]">
      {/* Friend Conversations List */}
      <div
        className={`border-b md:border-b-0 md:border-r border-white/[0.07] flex flex-col min-h-0 bg-[#090E18]/90 ${
          activeFriend ? 'hidden md:flex' : 'flex'
        }`}
      >
        <div className="px-4 py-3.5 border-b border-white/[0.07] flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[#F4F2EE] flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-[#6BB0FF]" />
            Tin nhắn bạn bè
          </h2>
          <span className="text-[11px] text-[#6E7A8D] tabular-nums">{friends.length}</span>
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
                className={`w-full text-left px-4 py-3.5 flex items-center gap-3 transition-colors cursor-pointer ${
                  isSelected ? 'bg-[#1D72F3]/14 border-l-2 border-[#4092FF]' : 'hover:bg-white/[0.03] border-l-2 border-transparent'
                }`}
              >
                <div className="relative shrink-0">
                  <UserAvatar photoURL={f.photoURL} name={f.displayName} size="sm" />
                  {isUnread && (
                    <span className="w-2.5 h-2.5 rounded-full bg-[#4092FF] ring-2 ring-[#090E18] absolute -top-0.5 -right-0.5" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1.5">
                    <p className={`text-[13.5px] truncate ${isUnread ? 'font-semibold text-white' : 'font-medium text-[#E5E7EB]'}`}>
                      {f.displayName} <span className="text-[11px]">{getCountryFlag(f.country)}</span>
                    </p>
                    {thread && (
                      <span className="text-[10.5px] text-[#6E7A8D] shrink-0">
                        {formatRelativeTimeVi(thread.lastMessageAt)}
                      </span>
                    )}
                  </div>
                  <p className={`text-xs truncate mt-0.5 ${isUnread ? 'text-[#CFE4FF] font-medium' : 'text-[#6E7A8D]'}`}>
                    {thread
                      ? `${thread.lastMessageSenderId === myUid ? 'Bạn: ' : ''}${formatThreadPreview(thread.lastMessageText)}`
                      : `@${f.username} · Bắt đầu trò chuyện`}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Chat Pane */}
      <div className={`flex flex-col min-h-0 min-w-0 ${!activeFriend ? 'hidden md:flex' : 'flex'}`}>
        {!activeFriend ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-2.5 text-[#6E7A8D]">
            <div className="w-12 h-12 rounded-2xl bg-white/[0.04] border border-white/[0.06] flex items-center justify-center mb-1">
              <MessageSquare className="w-5 h-5 text-[#94A3B8]" />
            </div>
            <p className="text-sm font-medium text-[#CBD5E1]">Chọn một người bạn để bắt đầu</p>
            <p className="text-xs max-w-xs leading-relaxed">
              Bạn có thể trò chuyện riêng hoặc gửi lời mời đấu cờ trực tiếp ngay trong khung chat.
            </p>
          </div>
        ) : (
          <>
            {/* Chat header */}
            <div className="px-3 sm:px-4 py-2.5 sm:py-3 border-b border-white/[0.07] flex items-center justify-between gap-2 sm:gap-3 bg-[#0A101B]">
              <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => onSelectFriend(null)}
                  aria-label="Quay lại danh sách"
                  className="md:hidden min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-[#94A3B8] hover:text-white hover:bg-white/[0.06] cursor-pointer shrink-0"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>
                <UserAvatar photoURL={activeFriend.photoURL} name={activeFriend.displayName} size="sm" />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#F4F2EE] truncate flex items-center gap-1.5">
                    <span className="truncate">{activeFriend.displayName}</span>
                    <span className="text-xs shrink-0">{getCountryFlag(activeFriend.country)}</span>
                  </p>
                  <p className="text-[11px] text-[#34D399]/90 truncate">Bạn bè · @{activeFriend.username}</p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowInvitePicker((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 sm:px-3 min-h-[40px] py-2 text-xs font-semibold border transition-colors shrink-0 cursor-pointer whitespace-nowrap ${
                  showInvitePicker
                    ? 'bg-[#CBB47E]/20 border-[#CBB47E]/50 text-[#F0DFB3]'
                    : 'bg-[#CBB47E]/10 hover:bg-[#CBB47E]/18 border-[#CBB47E]/30 text-[#E4D1A1]'
                }`}
              >
                <Swords className="w-3.5 h-3.5 shrink-0" />
                <span className="sm:hidden">Mời cờ</span>
                <span className="hidden sm:inline">Mời chơi cờ</span>
              </button>
            </div>

            {/* Inline Chess Invite Composer */}
            {showInvitePicker && (
              <div className="px-4 py-3.5 border-b border-[#CBB47E]/20 bg-[#121622] space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#E4D1A1]">
                    <Swords className="w-3.5 h-3.5" />
                    <span>Gửi lời mời đấu cờ tới {activeFriend.displayName}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowInvitePicker(false)}
                    aria-label="Đóng bảng mời chơi cờ"
                    className="p-1 rounded-lg text-[#8B95A6] hover:text-white cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {INVITE_PRESETS.map((tc) => {
                    const selected = inviteTimeId === tc.id;
                    return (
                      <button
                        key={tc.id}
                        type="button"
                        onClick={() => setInviteTimeId(tc.id)}
                        className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium border transition-colors cursor-pointer ${
                          selected
                            ? 'bg-[#1D72F3]/20 border-[#4092FF]/50 text-white'
                            : 'bg-[#0B1120] border-white/[0.07] text-[#94A3B8] hover:text-white hover:border-white/[0.15]'
                        }`}
                      >
                        <Clock className="w-3 h-3 opacity-80" />
                        {tc.label}
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="inline-flex rounded-lg bg-[#090E18] p-0.5 border border-white/[0.07]">
                    <button
                      type="button"
                      onClick={() => setInviteRanked(false)}
                      className={`px-3 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                        !inviteRanked ? 'bg-white/[0.1] text-white' : 'text-[#8B95A6] hover:text-white'
                      }`}
                    >
                      Giao hữu
                    </button>
                    <button
                      type="button"
                      onClick={() => setInviteRanked(true)}
                      className={`inline-flex items-center gap-1 px-3 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                        inviteRanked ? 'bg-[#CBB47E]/25 text-[#F0DFB3]' : 'text-[#8B95A6] hover:text-white'
                      }`}
                    >
                      <Trophy className="w-3 h-3" />
                      Xếp hạng
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={sendingInvite}
                    onClick={handleSendInvite}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#CBB47E] hover:bg-[#D8C493] text-[#0D1320] px-4 py-2 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-55"
                  >
                    {sendingInvite ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Swords className="w-3.5 h-3.5" />
                    )}
                    {sendingInvite ? 'Đang tạo phòng...' : 'Tạo phòng & gửi lời mời'}
                  </button>
                </div>
              </div>
            )}

            {/* Messages list */}
            <div className="flex-1 overflow-y-auto ch-scroll p-4 sm:p-5 space-y-3 bg-[#070B13]">
              {loadingMsgs ? (
                <div className="flex items-center justify-center py-8 text-xs text-[#6E7A8D] gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Đang tải tin nhắn...
                </div>
              ) : messages.length === 0 ? (
                <p className="text-xs text-[#6E7A8D] text-center py-10">
                  Hãy gửi lời chào đầu tiên hoặc rủ {activeFriend.displayName} làm một ván cờ!
                </p>
              ) : (
                messages.map((m) => {
                  const mine = m.senderId === myUid;
                  const invite = parseChessInviteMessage(m.text);

                  if (invite) {
                    return (
                      <div key={m.id} className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
                        <div className="w-full max-w-[290px] rounded-2xl border border-[#CBB47E]/30 bg-gradient-to-br from-[#141A29] to-[#0D1320] p-4 shadow-sm space-y-3">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div className="w-9 h-9 rounded-xl bg-[#CBB47E]/15 border border-[#CBB47E]/35 flex items-center justify-center shrink-0">
                                <Swords className="w-4 h-4 text-[#E4D1A1]" />
                              </div>
                              <div className="min-w-0">
                                <p className="text-[13px] font-semibold text-[#F4F2EE]">Lời mời chơi cờ vua</p>
                                <p className="text-[11px] text-[#94A3B8] truncate">
                                  {mine ? 'Bạn đã mời' : `${activeFriend.displayName} mời bạn`}
                                </p>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center justify-between gap-2 rounded-xl bg-[#090E18]/90 border border-white/[0.06] px-3 py-2 text-xs">
                            <div className="flex items-center gap-2 text-[#E5E7EB]">
                              <Clock className="w-3.5 h-3.5 text-[#CBB47E]" />
                              <span className="font-semibold">{invite.label}</span>
                              <span className="text-[#475569]">·</span>
                              <span className={invite.ranked ? 'text-[#E4D1A1]' : 'text-[#94A3B8]'}>
                                {invite.ranked ? 'Xếp hạng' : 'Giao hữu'}
                              </span>
                            </div>
                            <span className="font-mono text-[11px] text-[#6BB0FF] tracking-wider">
                              {invite.code}
                            </span>
                          </div>

                          <button
                            type="button"
                            onClick={() => {
                              if (mine) {
                                navigate(`/play/online?roomId=${encodeURIComponent(invite.roomId)}`);
                              } else {
                                navigate(`/play/online?joinCode=${encodeURIComponent(invite.code)}`);
                              }
                            }}
                            className={`w-full rounded-xl py-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                              mine
                                ? 'bg-white/[0.07] hover:bg-white/[0.12] border border-white/[0.1] text-[#F4F2EE]'
                                : 'bg-[#CBB47E] hover:bg-[#D8C493] text-[#0D1320]'
                            }`}
                          >
                            {mine ? 'Vào phòng chờ' : 'Chấp nhận & vào bàn'}
                          </button>
                        </div>
                        <span className="text-[10px] text-[#5B6474] mt-1 px-1">
                          {formatRelativeTimeVi(m.createdAt)}
                        </span>
                      </div>
                    );
                  }

                  return (
                    <div key={m.id} className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
                      <div
                        className={`max-w-[82%] sm:max-w-[70%] rounded-2xl px-4 py-2.5 text-[13.5px] leading-relaxed whitespace-pre-wrap break-words ${
                          mine
                            ? 'bg-[#1D72F3] text-white rounded-br-sm'
                            : 'bg-[#121927] text-[#E5E7EB] border border-white/[0.06] rounded-bl-sm'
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
            <form onSubmit={handleSend} className="p-2.5 sm:p-3 border-t border-white/[0.07] bg-[#0A101B] flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowInvitePicker((v) => !v)}
                aria-label="Mời chơi cờ"
                title="Mời chơi cờ vua"
                className="w-11 h-11 sm:w-10 sm:h-10 rounded-full bg-[#CBB47E]/12 hover:bg-[#CBB47E]/22 border border-[#CBB47E]/30 text-[#E4D1A1] flex items-center justify-center shrink-0 cursor-pointer transition-colors"
              >
                <Swords className="w-4 h-4" />
              </button>
              <input
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                maxLength={1000}
                placeholder={`Nhắn cho ${activeFriend.displayName}...`}
                className="flex-1 min-w-0 rounded-full bg-[#070B13] border border-white/[0.09] focus:border-[#4092FF]/70 focus:outline-none px-4 py-2.5 text-[15px] sm:text-sm text-[#F4F2EE] placeholder:text-[#64748B] min-h-[44px] sm:min-h-[42px]"
              />
              <button
                type="submit"
                disabled={sending || !draft.trim()}
                aria-label="Gửi tin nhắn"
                className="w-11 h-11 sm:w-10 sm:h-10 rounded-full bg-[#1D72F3] hover:bg-[#3B82F6] text-white flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-40 transition-colors"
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

