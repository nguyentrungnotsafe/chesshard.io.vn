import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Bell,
  Compass,
  FileText,
  Loader2,
  MessageSquare,
  MessagesSquare,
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
  subscribeToUserCommunityPosts,
} from '../services/community';
import { getCountryFlag } from '../utils/country';
import { FriendsMessagesHub, type SocialSubTab } from '../components/community/FriendsMessagesHub';
import { NotificationsPanel } from '../components/community/NotificationsPanel';
import { PostCard } from '../components/community/PostCard';
import { PostComposer } from '../components/community/PostComposer';
import { UserAvatar } from '../components/community/UserAvatar';

type CommunityTab =
  | 'discover'
  | 'friends_feed'
  | 'my_posts'
  | 'social'
  | 'find_friends'
  | 'messages'
  | 'notifications';

const VALID_TABS: CommunityTab[] = [
  'discover',
  'friends_feed',
  'my_posts',
  'social',
  'find_friends',
  'messages',
  'notifications',
];

function normalizeCommunityTab(raw: string | null): { tab: CommunityTab; sub: SocialSubTab } {
  if (raw === 'find_friends') return { tab: 'social', sub: 'friends' };
  if (raw === 'messages') return { tab: 'social', sub: 'messages' };
  if (raw && VALID_TABS.includes(raw as CommunityTab)) {
    return { tab: raw as CommunityTab, sub: 'messages' };
  }
  return { tab: 'discover', sub: 'messages' };
}

export const CommunityPage: React.FC = () => {
  const { firebaseUser, profile, showToast } = useApp();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialState = normalizeCommunityTab(searchParams.get('tab'));
  const highlightedPostId = searchParams.get('post');

  const [tab, setTab] = useState<CommunityTab>(initialState.tab);
  const [socialSubTab, setSocialSubTab] = useState<SocialSubTab>(initialState.sub);
  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [postsLoading, setPostsLoading] = useState(true);
  const [myPosts, setMyPosts] = useState<CommunityPost[]>([]);
  const [myPostsLoading, setMyPostsLoading] = useState(false);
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
      setMyPosts([]);
      setMyPostsLoading(false);
      setFriends([]);
      setIncomingRequests([]);
      setOutgoingRequests([]);
      setThreads([]);
      setNotifications([]);
      return;
    }
    const uid = firebaseUser.uid;
    setMyPostsLoading(true);
    const unsubMyPosts = subscribeToUserCommunityPosts(
      uid,
      (items) => {
        setMyPosts(items);
        setMyPostsLoading(false);
      },
      () => setMyPostsLoading(false),
    );
    const unsubFriends = subscribeToFriendships(uid, (summaries) => setFriends(summaries));
    const unsubInc = subscribeToIncomingFriendRequests(uid, setIncomingRequests);
    const unsubOut = subscribeToOutgoingFriendRequests(uid, setOutgoingRequests);
    const unsubThreads = subscribeToDirectChats(uid, setThreads);
    const unsubNotifs = subscribeToNotifications(uid, setNotifications);
    return () => {
      unsubMyPosts();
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
    if (tab === 'my_posts') return myPosts;
    if (!firebaseUser) return [];
    return posts.filter((p) => p.authorId === firebaseUser.uid || friendUidSet.has(p.authorId));
  }, [tab, posts, myPosts, firebaseUser, friendUidSet]);

  const myStats = useMemo(() => {
    let likes = 0;
    let comments = 0;
    for (const p of myPosts) {
      likes += p.likeCount ?? 0;
      comments += p.commentCount ?? 0;
    }
    return { count: myPosts.length, likes, comments };
  }, [myPosts]);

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

  const socialBadgeCount = unreadChatCount + incomingRequests.length;

  const switchTab = (next: CommunityTab, sub?: SocialSubTab) => {
    const resolvedTab = next === 'find_friends' || next === 'messages' ? 'social' : next;
    const resolvedSub =
      sub ?? (next === 'find_friends' ? 'friends' : next === 'messages' ? 'messages' : undefined);
    setTab(resolvedTab);
    if (resolvedSub) setSocialSubTab(resolvedSub);
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set(
      'tab',
      resolvedTab === 'social' && resolvedSub === 'friends' ? 'find_friends' : resolvedTab,
    );
    if (resolvedTab !== 'discover') nextParams.delete('post');
    setSearchParams(nextParams, { replace: true });
  };

  const handleToggleSocial = () => {
    if (tab === 'social') {
      switchTab('discover');
      return;
    }
    const defaultSub: SocialSubTab =
      unreadChatCount > 0 ? 'messages' : incomingRequests.length > 0 || friends.length === 0 ? 'friends' : 'messages';
    switchTab('social', defaultSub);
  };

  const handleToggleNotifications = () => {
    if (tab === 'notifications') {
      switchTab('discover');
      return;
    }
    switchTab('notifications');
  };

  const handleChangeSocialSubTab = (sub: SocialSubTab) => {
    setSocialSubTab(sub);
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set('tab', sub === 'friends' ? 'find_friends' : 'messages');
    nextParams.delete('post');
    setSearchParams(nextParams, { replace: true });
  };

  const handleOpenPostFromNotif = (postId: string) => {
    setTab('discover');
    setSearchParams({ tab: 'discover', post: postId }, { replace: true });
  };

  const handleStartChat = (friendUid: string) => {
    setSelectedChatFriendUid(friendUid);
    switchTab('social', 'messages');
  };

  const handleRequireLogin = () => {
    showToast('Vui lòng đăng nhập để sử dụng tính năng này.', 'info');
    navigate('/login');
  };

  const feedTabs: Array<{
    id: CommunityTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'discover', label: 'Đề xuất', icon: Compass },
    { id: 'friends_feed', label: 'Bài bạn bè', icon: Users },
    { id: 'my_posts', label: 'Bài của mình', icon: FileText },
  ];

  const isFeedTab = tab === 'discover' || tab === 'friends_feed' || tab === 'my_posts';
  const activeFeedLoading = tab === 'my_posts' ? myPostsLoading : postsLoading;

  return (
    <div className="max-w-[1140px] mx-auto space-y-4 sm:space-y-5 pb-2">
      {/* Compact Top Bar: Icon-only Friends & Chat (left) | Title (center) | Icon-only Notifications (right) */}
      <header className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={handleToggleSocial}
          aria-label="Bạn bè & Nhắn tin"
          aria-pressed={tab === 'social'}
          title="Bạn bè & Nhắn tin"
          className={`relative w-11 h-11 rounded-2xl border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
            tab === 'social'
              ? 'bg-[#1D72F3]/20 border-[#4092FF]/55 text-[#6BB0FF]'
              : 'bg-[#0D1320]/90 border-white/[0.09] text-[#E5E7EB] hover:bg-white/[0.06] hover:border-white/[0.16]'
          }`}
        >
          <MessagesSquare className="w-5 h-5" />
          {socialBadgeCount > 0 && (
            <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-semibold flex items-center justify-center tabular-nums ring-2 ring-[#06080D]">
              {socialBadgeCount > 99 ? '99+' : socialBadgeCount}
            </span>
          )}
        </button>

        <div className="text-center min-w-0 flex-1">
          <p className="text-[10.5px] uppercase tracking-[0.2em] text-[#CBB47E] truncate">
            Câu lạc bộ ChessHard
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#F4F2EE] leading-tight truncate">
            Cộng đồng kỳ thủ
          </h1>
        </div>

        <button
          type="button"
          onClick={handleToggleNotifications}
          aria-label="Thông báo"
          aria-pressed={tab === 'notifications'}
          title="Thông báo"
          className={`relative w-11 h-11 rounded-2xl border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
            tab === 'notifications'
              ? 'bg-[#1D72F3]/20 border-[#4092FF]/55 text-[#6BB0FF]'
              : 'bg-[#0D1320]/90 border-white/[0.09] text-[#E5E7EB] hover:bg-white/[0.06] hover:border-white/[0.16]'
          }`}
        >
          <Bell className="w-5 h-5" />
          {unreadNotifCount > 0 && (
            <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-semibold flex items-center justify-center tabular-nums ring-2 ring-[#06080D]">
              {unreadNotifCount > 99 ? '99+' : unreadNotifCount}
            </span>
          )}
        </button>
      </header>

      {/* Clean 3-Tab Feed Bar */}
      <nav
        aria-label="Mục cộng đồng"
        className="grid grid-cols-3 sm:flex sm:items-center sm:gap-2 border-b border-white/[0.08]"
      >
        {feedTabs.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => switchTab(item.id)}
              className={`relative inline-flex items-center justify-center sm:justify-start gap-1.5 sm:gap-2 px-2 sm:px-4 min-h-[44px] py-2.5 text-xs sm:text-[13.5px] font-medium whitespace-nowrap transition-colors cursor-pointer border-b-2 -mb-px ${
                active
                  ? 'border-[#4092FF] text-[#F4F2EE]'
                  : 'border-transparent text-[#8B95A6] hover:text-[#E5E7EB]'
              }`}
            >
              <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#6BB0FF]' : 'text-[#6E7A8D]'}`} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Main Content */}
      {isFeedTab ? (
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_300px] gap-4 sm:gap-6 items-start">
          {/* Feed column */}
          <div className="space-y-4 min-w-0">
            {/* Personal Post Stats Strip (My Posts tab) */}
            {tab === 'my_posts' && firebaseUser && (
              <div className="grid grid-cols-3 gap-2 sm:gap-3">
                <div className="rounded-2xl bg-[#0D1320]/90 border border-white/[0.07] px-3 sm:px-4 py-3 sm:py-3.5 text-center sm:text-left">
                  <p className="text-[10.5px] sm:text-[11px] text-[#8B95A6]">Bài đã đăng</p>
                  <p className="text-lg sm:text-2xl font-semibold text-[#F4F2EE] tabular-nums mt-0.5">
                    {myStats.count}
                  </p>
                </div>
                <div className="rounded-2xl bg-[#0D1320]/90 border border-white/[0.07] px-3 sm:px-4 py-3 sm:py-3.5 text-center sm:text-left">
                  <p className="text-[10.5px] sm:text-[11px] text-[#8B95A6]">Lượt thích nhận</p>
                  <p className="text-lg sm:text-2xl font-semibold text-[#F4F2EE] tabular-nums mt-0.5">
                    {myStats.likes}
                  </p>
                </div>
                <div className="rounded-2xl bg-[#0D1320]/90 border border-white/[0.07] px-3 sm:px-4 py-3 sm:py-3.5 text-center sm:text-left">
                  <p className="text-[10.5px] sm:text-[11px] text-[#8B95A6]">Bình luận nhận</p>
                  <p className="text-lg sm:text-2xl font-semibold text-[#F4F2EE] tabular-nums mt-0.5">
                    {myStats.comments}
                  </p>
                </div>
              </div>
            )}

            {firebaseUser && profile ? (
              <PostComposer
                profile={profile}
                onCreated={() => {
                  if (tab === 'friends_feed') return;
                }}
                showToast={showToast}
              />
            ) : (
              <div className="rounded-2xl bg-[#0D1320]/90 border border-white/[0.07] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-xs sm:text-sm text-[#94A3B8]">
                  Đăng nhập để đăng bài với nhiều ảnh, thích, bình luận, kết bạn và rủ bạn bè chơi cờ.
                </p>
                <Link
                  to="/login"
                  className="ch-btn-primary rounded-xl px-4 py-2.5 text-xs font-semibold whitespace-nowrap shrink-0 text-center min-h-[42px] inline-flex items-center justify-center"
                >
                  Đăng nhập
                </Link>
              </div>
            )}

            {activeFeedLoading ? (
              <div className="rounded-2xl bg-[#0D1320]/90 border border-white/[0.07] p-10 flex items-center justify-center gap-2 text-sm text-[#94A3B8]">
                <Loader2 className="w-4 h-4 animate-spin" />
                Đang tải bài viết...
              </div>
            ) : (tab === 'friends_feed' || tab === 'my_posts') && !firebaseUser ? (
              <div className="rounded-2xl bg-[#0D1320]/90 border border-white/[0.07] p-10 text-center space-y-3">
                {tab === 'my_posts' ? (
                  <FileText className="w-7 h-7 text-[#6BB0FF] mx-auto" />
                ) : (
                  <Users className="w-7 h-7 text-[#6BB0FF] mx-auto" />
                )}
                <p className="text-sm text-[#CBD5E1]">
                  {tab === 'my_posts'
                    ? 'Đăng nhập để quản lý các bài viết bạn đã đăng.'
                    : 'Đăng nhập để xem bài viết từ bạn bè của bạn.'}
                </p>
                <Link to="/login" className="inline-flex ch-btn-primary rounded-xl px-5 py-2 text-xs font-semibold">
                  Đăng nhập
                </Link>
              </div>
            ) : displayedPosts.length === 0 ? (
              <div className="rounded-2xl bg-[#0D1320]/90 border border-white/[0.07] p-10 text-center space-y-3">
                <p className="text-sm font-medium text-[#E5E7EB]">
                  {tab === 'my_posts'
                    ? 'Bạn chưa đăng bài viết nào.'
                    : tab === 'friends_feed'
                      ? 'Chưa có bài viết nào từ bạn bè.'
                      : 'Chưa có bài viết nào. Hãy mở màn bằng bài chia sẻ đầu tiên!'}
                </p>
                <p className="text-xs text-[#6E7A8D] max-w-sm mx-auto">
                  {tab === 'my_posts'
                    ? 'Hãy dùng khung soạn bài ở trên để chia sẻ ván cờ hay hoặc khoảnh khắc đáng nhớ.'
                    : tab === 'friends_feed'
                      ? 'Kết bạn thêm để cập nhật hoạt động của các kỳ thủ quen thuộc.'
                      : 'Bạn có thể đính kèm tiêu đề và nhiều ảnh.'}
                </p>
                {tab === 'friends_feed' && (
                  <button
                    type="button"
                    onClick={() => switchTab('social', 'friends')}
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
            {firebaseUser && profile ? (
              <>
                {/* Classy Personal Profile Summary Card */}
                <div className="rounded-2xl bg-[#0D1320]/90 border border-white/[0.07] p-5 space-y-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <UserAvatar photoURL={profile.photoURL} name={profile.displayName} size="md" />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-[#F4F2EE] truncate flex items-center gap-1.5">
                        <span className="truncate">{profile.displayName}</span>
                        <span className="text-xs shrink-0">{getCountryFlag(profile.country)}</span>
                      </p>
                      <p className="text-xs text-[#8B95A6] truncate">@{profile.username}</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 pt-3 border-t border-white/[0.06] text-center">
                    <div>
                      <p className="text-sm font-semibold text-[#E4D1A1] tabular-nums">{profile.rating}</p>
                      <p className="text-[10.5px] text-[#6E7A8D]">ELO</p>
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-[#F4F2EE] tabular-nums">{friends.length}</p>
                      <p className="text-[10.5px] text-[#6E7A8D]">Bạn bè</p>
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-[#F4F2EE] tabular-nums">{myPosts.length}</p>
                      <p className="text-[10.5px] text-[#6E7A8D]">Bài đăng</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => switchTab('my_posts')}
                      className="rounded-xl bg-white/[0.05] hover:bg-white/[0.09] border border-white/[0.08] py-2 text-xs font-medium text-[#E5E7EB] transition-colors cursor-pointer"
                    >
                      Bài của mình
                    </button>
                    <button
                      type="button"
                      onClick={() => switchTab('social', 'messages')}
                      className="rounded-xl bg-[#1D72F3]/15 hover:bg-[#1D72F3]/25 border border-[#4092FF]/30 py-2 text-xs font-medium text-[#93C5FD] transition-colors cursor-pointer"
                    >
                      Nhắn tin
                    </button>
                  </div>
                </div>

                {/* Friend Requests Card */}
                <div className="rounded-2xl bg-[#0D1320]/90 border border-white/[0.07] p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#94A3B8]">
                      Lời mời kết bạn
                    </h2>
                    <button
                      type="button"
                      onClick={() => switchTab('social', 'friends')}
                      className="text-xs text-[#6BB0FF] hover:text-[#93C5FD] cursor-pointer"
                    >
                      Xem tất cả
                    </button>
                  </div>
                  {incomingRequests.length === 0 ? (
                    <p className="text-xs text-[#6E7A8D]">Không có lời mời mới.</p>
                  ) : (
                    <div className="space-y-2.5">
                      {incomingRequests.slice(0, 3).map((r) => (
                        <div key={r.pairId} className="flex items-center gap-2.5">
                          <UserAvatar photoURL={r.fromPhotoURL} name={r.fromDisplayName} size="xs" />
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold text-[#F4F2EE] truncate">
                              {r.fromDisplayName} {getCountryFlag(r.fromCountry)}
                            </p>
                            <p className="text-[11px] text-[#6E7A8D] truncate">@{r.fromUsername}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Friends Quick Chat Card */}
                <div className="rounded-2xl bg-[#0D1320]/90 border border-white/[0.07] p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#94A3B8]">
                      Bạn bè ({friends.length})
                    </h2>
                    <button
                      type="button"
                      onClick={() => switchTab('social', 'messages')}
                      className="text-xs text-[#6BB0FF] hover:text-[#93C5FD] cursor-pointer"
                    >
                      Nhắn tin
                    </button>
                  </div>
                  {friends.length === 0 ? (
                    <div className="space-y-2">
                      <p className="text-xs text-[#6E7A8D]">Kết bạn bằng @username để trò chuyện và mời đấu cờ.</p>
                      <button
                        type="button"
                        onClick={() => switchTab('social', 'friends')}
                        className="w-full rounded-xl bg-white/[0.05] hover:bg-white/[0.09] border border-white/[0.08] py-2 text-xs font-medium text-[#E5E7EB] cursor-pointer transition-colors"
                      >
                        Tìm bạn ngay
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-1">
                      {friends.slice(0, 8).map((f) => (
                        <button
                          key={f.pairId}
                          type="button"
                          onClick={() => handleStartChat(f.uid)}
                          className="w-full flex items-center gap-2.5 rounded-xl px-2 py-2 hover:bg-white/[0.04] text-left cursor-pointer transition-colors"
                        >
                          <UserAvatar photoURL={f.photoURL} name={f.displayName} size="xs" />
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-medium text-[#E5E7EB] truncate">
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
              <div className="rounded-2xl bg-[#0D1320]/90 border border-white/[0.07] p-5 space-y-2 text-xs text-[#8B95A6] leading-relaxed">
                <p className="font-semibold text-[#F4F2EE]">Tham gia cộng đồng ChessHard</p>
                <p>Đăng nhập để chia sẻ ván cờ, nhiều ảnh, kết bạn bằng @username, nhắn tin riêng và mời bạn bè đấu cờ trực tuyến.</p>
              </div>
            )}
          </aside>
        </div>
      ) : !firebaseUser || !profile ? (
        <div className="rounded-2xl bg-[#0D1320]/90 border border-white/[0.07] p-10 text-center space-y-4">
          <Users className="w-8 h-8 text-[#6BB0FF] mx-auto" />
          <p className="text-sm text-[#CBD5E1]">
            Đăng nhập để kết bạn, nhắn tin riêng với bạn bè và xem thông báo.
          </p>
          <Link to="/login" className="inline-flex ch-btn-primary rounded-xl px-5 py-2.5 text-xs font-semibold">
            Đăng nhập ngay
          </Link>
        </div>
      ) : tab === 'social' ? (
        <FriendsMessagesHub
          myUid={firebaseUser.uid}
          currentProfile={profile}
          activeSubTab={socialSubTab}
          onChangeSubTab={handleChangeSocialSubTab}
          friends={friends}
          incomingRequests={incomingRequests}
          outgoingRequests={outgoingRequests}
          threads={threads}
          unreadChatCount={unreadChatCount}
          selectedFriendUid={selectedChatFriendUid}
          onSelectFriend={setSelectedChatFriendUid}
          onStartChat={handleStartChat}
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

