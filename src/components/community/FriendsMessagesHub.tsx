import React from 'react';
import { MessageSquare, UserPlus } from 'lucide-react';
import type {
  DirectChatThread,
  FriendRequestDoc,
  FriendSummary,
  PublicProfile,
} from '../../types/chess';
import { FriendsPanel } from './FriendsPanel';
import { MessengerPanel } from './MessengerPanel';

export type SocialSubTab = 'messages' | 'friends';

interface FriendsMessagesHubProps {
  myUid: string;
  currentProfile: PublicProfile;
  activeSubTab: SocialSubTab;
  onChangeSubTab: (sub: SocialSubTab) => void;
  friends: FriendSummary[];
  incomingRequests: FriendRequestDoc[];
  outgoingRequests: FriendRequestDoc[];
  threads: DirectChatThread[];
  unreadChatCount: number;
  selectedFriendUid: string | null;
  onSelectFriend: (uid: string | null) => void;
  onStartChat: (friendUid: string) => void;
  showToast: (msg: string, type?: 'info' | 'success' | 'error') => void;
}

export const FriendsMessagesHub: React.FC<FriendsMessagesHubProps> = ({
  myUid,
  currentProfile,
  activeSubTab,
  onChangeSubTab,
  friends,
  incomingRequests,
  outgoingRequests,
  threads,
  unreadChatCount,
  selectedFriendUid,
  onSelectFriend,
  onStartChat,
  showToast,
}) => {
  return (
    <div className="space-y-3 sm:space-y-4">
      {/* Compact Unified Switcher: Messages & Friends */}
      <div className="flex items-center justify-between gap-2 rounded-2xl bg-[#0D1320]/90 border border-white/[0.07] p-1.5">
        <div className="grid grid-cols-2 flex-1 sm:flex-none sm:inline-flex gap-1">
          <button
            type="button"
            onClick={() => onChangeSubTab('messages')}
            className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 min-h-[42px] text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              activeSubTab === 'messages'
                ? 'bg-[#1D72F3]/20 text-[#F4F2EE] border border-[#4092FF]/40'
                : 'text-[#8B95A6] hover:text-[#E5E7EB] hover:bg-white/[0.04] border border-transparent'
            }`}
          >
            <MessageSquare
              className={`w-4 h-4 shrink-0 ${activeSubTab === 'messages' ? 'text-[#6BB0FF]' : ''}`}
            />
            <span>Nhắn tin</span>
            {unreadChatCount > 0 && (
              <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-semibold flex items-center justify-center tabular-nums">
                {unreadChatCount > 99 ? '99+' : unreadChatCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => onChangeSubTab('friends')}
            className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 min-h-[42px] text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              activeSubTab === 'friends'
                ? 'bg-[#1D72F3]/20 text-[#F4F2EE] border border-[#4092FF]/40'
                : 'text-[#8B95A6] hover:text-[#E5E7EB] hover:bg-white/[0.04] border border-transparent'
            }`}
          >
            <UserPlus
              className={`w-4 h-4 shrink-0 ${activeSubTab === 'friends' ? 'text-[#6BB0FF]' : ''}`}
            />
            <span>Kết bạn</span>
            {incomingRequests.length > 0 && (
              <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-semibold flex items-center justify-center tabular-nums">
                {incomingRequests.length > 99 ? '99+' : incomingRequests.length}
              </span>
            )}
          </button>
        </div>

        <span className="hidden sm:inline-block text-xs text-[#6E7A8D] pr-2.5 tabular-nums whitespace-nowrap">
          {friends.length} bạn bè
        </span>
      </div>

      {activeSubTab === 'messages' ? (
        <MessengerPanel
          myUid={myUid}
          currentProfile={currentProfile}
          friends={friends}
          threads={threads}
          selectedFriendUid={selectedFriendUid}
          onSelectFriend={onSelectFriend}
          onGoToFindFriends={() => onChangeSubTab('friends')}
          showToast={showToast}
        />
      ) : (
        <FriendsPanel
          currentProfile={currentProfile}
          friends={friends}
          incomingRequests={incomingRequests}
          outgoingRequests={outgoingRequests}
          onStartChat={onStartChat}
          showToast={showToast}
        />
      )}
    </div>
  );
};
