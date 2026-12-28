import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Bell,
  Compass,
  Loader2,
  MessageSquare,
  UserPlus,
  Users,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type {
  CommunityNotification,
  CommunityPost,
  DirectChatThread,
  FriendRequestDoc,
  FriendSummary,
} from '../types/chess';
import {
  subscribeToCommunityPosts,
  subscribeToDirectChats,
  subscribeToFriendships,
  subscribeToIncomingFriendRequests,
  subscribeToNotifications,
  subscribeToOutgoingFriendRequests,
} from '../services/community';
import { getCountryFlag } from '../utils/country';
import { FriendsPanel } from '../components/community/FriendsPanel';
import { MessengerPanel } from '../components/community/MessengerPanel';
import { NotificationsPanel } from '../components/community/NotificationsPanel';
import { PostCard } from '../components/community/PostCard';
import { PostComposer } from '../components/community/PostComposer';
import { UserAvatar } from '../components/community/UserAvatar';

type CommunityTab = 'discover' | 'friends_feed' | 'find_friends' | 'messages' | 'notifications';

export const CommunityPage: React.FC = () => {
  const { firebaseUser, profile, showToast } = useApp();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialTab = (searchParams.get('tab') as CommunityTab | null) ?? 'discover';
  const highlightedPostId = searchParams.get('post');

  const [tab, setTab] = useState<CommunityTab>(
    ['discover', 'friends_feed', 'find_friends', 'messages', 'notifications'].includes(initialTab)
      ? initialTab
      : 'discover',
  );
  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [postsLoading, setPostsLoading] = useState(true);
  const [friends, setFriends] = useState<FriendSummary[]>([]);
  const [incomingRequests, setIncomingRequests] = useState<FriendRequestDoc[]>([]);
  const [outgoingRequests, setOutgoingRequests] = useState<FriendRequestDoc[]>([]);
  const [threads, setThreads] = useState<DirectChatThread[]>([]);
  const [notifications, setNotifications] = useState<CommunityNotification[]>([]);
  const [selectedChatFriendUid, setSelectedChatFriendUid] = useState<string | null>(null);

  // Public community feed
  useEffect(() => {
    setPostsLoading(true);
    const unsub = subscribeToCommunityPosts(
      (items) => {
        setPosts(items);
        setPostsLoading(false);
      },
      () => setPostsLoading(false),
    );
    return () => unsub();
  }, []);

  // Signed-in social subscriptions
  useEffect(() => {
    if (!firebaseUser) {
      setFriends([]);
      setIncomingRequests([]);
      setOutgoingRequests([]);
      setThreads([]);
      setNotifications([]);
      return;
    }
    const uid = firebaseUser.uid;
    const unsubFriends = subscribeToFriendships(uid, (summaries) => setFriends(summaries));
    const unsubInc = subscribeToIncomingFriendRequests(uid, setIncomingRequests);
    const unsubOut = subscribeToOutgoingFriendRequests(uid, setOutgoingRequests);
    const unsubThreads = subscribeToDirectChats(uid, setThreads);
    const unsubNotifs = subscribeToNotifications(uid, setNotifications);
    return () => {
      unsubFriends();
      unsubInc();
      unsubOut();
      unsubThreads();
      unsubNotifs();
    };
  }, [firebaseUser]);

  // Keep query param ?post=... scrolled into view once loaded
  useEffect(() => {
    if (!highlightedPostId || postsLoading) return;
    const timer = window.setTimeout(() => {
      const el = document.getElementById(`post-${highlightedPostId}`);
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 150);
    return () => window.clearTimeout(timer);
  }, [highlightedPostId, postsLoading, tab]);

  const friendUidSet = useMemo(() => new Set(friends.map((f) => f.uid)), [friends]);

  const displayedPosts = useMemo(() => {
    if (tab === 'discover') return posts;
    if (!firebaseUser) return [];
    return posts.filter((p) => p.authorId === firebaseUser.uid || friendUidSet.has(p.authorId));
  }, [tab, posts, firebaseUser, friendUidSet]);

  const unreadNotifCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications],
  );
  const unreadChatCount = useMemo(() => {
    if (!firebaseUser) return 0;
    return threads.filter((t) => {
      if (t.lastMessageSenderId === firebaseUser.uid) return false;
      const myRead = t.userA === firebaseUser.uid ? t.lastReadA : t.lastReadB;
      return t.lastMessageAt > myRead;
    }).length;
  }, [threads, firebaseUser]);

  const switchTab = (next: CommunityTab) => {
    setTab(next);
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set('tab', next);
    if (next !== 'discover') nextParams.delete('post');
    setSearchParams(nextParams, { replace: true });
  };

  const handleOpenPostFromNotif = (postId: string) => {
    setTab('discover');
    setSearchParams({ tab: 'discover', post: postId }, { replace: true });
  };

  const handleStartChat = (friendUid: string) => {
    setSelectedChatFriendUid(friendUid);
    switchTab('messages');
  };

  const handleRequireLogin = () => {
    showToast('Vui lòng đăng nhập để sử dụng tính năng này.', 'info');
    navigate('/login');
  };

  const tabs: Array<{
    id: CommunityTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }> = [
    { id: 'discover', label: 'Đề xuất', icon: Compass },
    { id: 'friends_feed', label: 'Bài bạn bè', icon: Users },
    { id: 'find_friends', label: 'Kết bạn', icon: UserPlus, badge: incomingRequests.length },
    { id: 'messages', label: 'Nhắn tin', icon: MessageSquare, badge: unreadChatCount },
    { id: 'notifications', label: 'Thông báo', icon: Bell, badge: unreadNotifCount },
  ];

  const isFeedTab = tab === 'discover' || tab === 'friends_feed';

  return (
    <div className="max-w-6xl mx-auto space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-4 border-b border-white/[0.08]">
        <div>
          <p className="text-[11px] uppercase tracking-[0.22em] text-[#CBB47E]">Câu lạc bộ ChessHard</p>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#F2F0EC] leading-tight mt-0.5">
            Cộng đồng kỳ thủ
          </h1>
        </div>
        {!firebaseUser && (
          <div className="flex items-center gap-2">
            <Link
              to="/login"
              className="ch-btn-primary rounded-xl px-4 py-2 text-xs font-semibold min-h-[38px] inline-flex items-center"
            >
              Đăng nhập để tham gia
            </Link>
          </div>
        )}
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 ch-scroll">
        {tabs.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => switchTab(item.id)}
              className={`relative inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs sm:text-[13px] font-medium whitespace-nowrap transition-colors shrink-0 cursor-pointer border ${
                active
                  ? 'bg-[#1D72F3]/18 border-[#4092FF]/45 text-white'
                  : 'bg-[#0B1120]/70 border-white/[0.06] text-[#94A3B8] hover:text-white hover:border-white/[0.14]'
              }`}
            >
              <Icon className={`w-4 h-4 ${active ? 'text-[#6BB0FF]' : 'text-[#64748B]'}`} />
              <span>{item.label}</span>
              {item.badge && item.badge > 0 ? (
                <span className="ml-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                  {item.badge > 99 ? '99+' : item.badge}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      {/* Main Content */}
      {isFeedTab ? (
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_300px] gap-5 items-start">
          {/* Feed column */}
          <div className="space-y-4 min-w-0">
            {firebaseUser && profile ? (
              <PostComposer
                profile={profile}
                onCreated={() => {
                  if (tab === 'friends_feed') return;
                }}
                showToast={showToast}
              />
            ) : (
              <div className="ch-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-xs sm:text-sm text-[#94A3B8]">
                  Đăng nhập để đăng bài với ảnh/video, thích, bình luận, kết bạn và nhắn tin riêng.
                </p>
                <Link
                  to="/login"
                  className="ch-btn-primary rounded-xl px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0 text-center"
                >
                  Đăng nhập
                </Link>
              </div>
            )}

            {postsLoading ? (
              <div className="ch-card p-10 flex items-center justify-center gap-2 text-sm text-[#94A3B8]">
                <Loader2 className="w-4 h-4 animate-spin" />
                Đang tải bài viết cộng đồng...
              </div>
            ) : tab === 'friends_feed' && !firebaseUser ? (
              <div className="ch-card p-8 text-center space-y-3">
                <Users className="w-7 h-7 text-[#6BB0FF] mx-auto" />
                <p className="text-sm text-[#CBD5E1]">Đăng nhập để xem bài viết từ bạn bè của bạn.</p>
                <Link to="/login" className="inline-flex ch-btn-primary rounded-xl px-5 py-2 text-xs font-semibold">
                  Đăng nhập
                </Link>
              </div>
            ) : displayedPosts.length === 0 ? (
              <div className="ch-card p-8 text-center space-y-3">
                <p className="text-sm font-medium text-[#E2E8F0]">
                  {tab === 'friends_feed'
                    ? 'Chưa có bài viết nào từ bạn bè.'
                    : 'Chưa có bài viết nào. Hãy đăng bài đầu tiên!'}
                </p>
                {tab === 'friends_feed' && (
                  <button
                    type="button"
                    onClick={() => switchTab('find_friends')}
                    className="ch-btn-primary rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer"
                  >
                    Tìm kiếm & kết bạn
                  </button>
                )}
              </div>
            ) : (
              displayedPosts.map((post) => (
                <PostCard
                  key={post.id}
                  post={post}
                  currentProfile={profile}
                  highlight={highlightedPostId === post.id}
                  onRequireLogin={handleRequireLogin}
                  showToast={showToast}
                />
              ))
            )}
          </div>

          {/* Desktop side rail */}
          <aside className="hidden lg:block space-y-4 sticky top-6">
            {firebaseUser ? (
              <>
                <div className="ch-card p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-xs font-bold uppercase tracking-[0.12em] text-[#94A3B8]">
                      Lời mời kết bạn
                    </h2>
                    <button
                      type="button"
                      onClick={() => switchTab('find_friends')}
                      className="text-xs text-[#6BB0FF] hover:text-[#93C5FD] cursor-pointer"
                    >
                      Xem tất cả
                    </button>
                  </div>
                  {incomingRequests.length === 0 ? (
                    <p className="text-xs text-[#64748B]">Không có lời mời mới.</p>
                  ) : (
                    <div className="space-y-2.5">
                      {incomingRequests.slice(0, 3).map((r) => (
                        <div key={r.pairId} className="flex items-center gap-2.5">
                          <UserAvatar photoURL={r.fromPhotoURL} name={r.fromDisplayName} size="xs" />
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold text-[#F8FAFC] truncate">
                              {r.fromDisplayName} {getCountryFlag(r.fromCountry)}
                            </p>
                            <p className="text-[11px] text-[#64748B] truncate">@{r.fromUsername}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="ch-card p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-xs font-bold uppercase tracking-[0.12em] text-[#94A3B8]">
                      Bạn bè ({friends.length})
                    </h2>
                    <button
                      type="button"
                      onClick={() => switchTab('messages')}
                      className="text-xs text-[#6BB0FF] hover:text-[#93C5FD] cursor-pointer"
                    >
                      Nhắn tin
                    </button>
                  </div>
                  {friends.length === 0 ? (
                    <div className="space-y-2">
                      <p className="text-xs text-[#64748B]">Kết bạn bằng @username để trò chuyện riêng.</p>
                      <button
                        type="button"
                        onClick={() => switchTab('find_friends')}
                        className="w-full ch-btn-ghost rounded-lg py-2 text-xs font-semibold cursor-pointer"
                      >
                        Tìm bạn ngay
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {friends.slice(0, 8).map((f) => (
                        <button
                          key={f.pairId}
                          type="button"
                          onClick={() => handleStartChat(f.uid)}
                          className="w-full flex items-center gap-2.5 rounded-lg px-2 py-1.5 hover:bg-white/[0.05] text-left cursor-pointer"
                        >
                          <UserAvatar photoURL={f.photoURL} name={f.displayName} size="xs" />
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-medium text-[#E2E8F0] truncate">
                              {f.displayName} {getCountryFlag(f.country)}
                            </p>
                          </div>
                          <MessageSquare className="w-3.5 h-3.5 text-[#6BB0FF] shrink-0" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="ch-card p-4 space-y-2 text-xs text-[#848E9E] leading-relaxed">
                <p className="font-semibold text-[#F8FAFC]">Tham gia cộng đồng ChessHard</p>
                <p>Đăng nhập để chia sẻ ván cờ, ảnh/video, kết bạn bằng @username và nhắn tin riêng cùng bạn bè.</p>
              </div>
            )}
          </aside>
        </div>
      ) : !firebaseUser || !profile ? (
        <div className="ch-card p-8 text-center space-y-4">
          <Users className="w-8 h-8 text-[#6BB0FF] mx-auto" />
          <p className="text-sm text-[#CBD5E1]">
            Đăng nhập để kết bạn, nhắn tin riêng với bạn bè và xem thông báo.
          </p>
          <Link to="/login" className="inline-flex ch-btn-primary rounded-xl px-5 py-2.5 text-xs font-semibold">
            Đăng nhập ngay
          </Link>
        </div>
      ) : tab === 'find_friends' ? (
        <FriendsPanel
          currentProfile={profile}
          friends={friends}
          incomingRequests={incomingRequests}
          outgoingRequests={outgoingRequests}
          onStartChat={handleStartChat}
          showToast={showToast}
        />
      ) : tab === 'messages' ? (
        <MessengerPanel
          myUid={firebaseUser.uid}
          friends={friends}
          threads={threads}
          selectedFriendUid={selectedChatFriendUid}
          onSelectFriend={setSelectedChatFriendUid}
          onGoToFindFriends={() => switchTab('find_friends')}
          showToast={showToast}
        />
      ) : (
        <NotificationsPanel
          currentProfile={profile}
          notifications={notifications}
          incomingRequests={incomingRequests}
          onOpenPost={handleOpenPostFromNotif}
          showToast={showToast}
        />
      )}
    </div>
  );
};
