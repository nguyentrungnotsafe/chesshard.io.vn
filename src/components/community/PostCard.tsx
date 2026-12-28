import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Heart,
  Loader2,
  MessageCircle,
  Pencil,
  Repeat2,
  Send,
  Share2,
  Trash2,
  X,
} from 'lucide-react';
import type { CommunityComment, CommunityPost, CommunityPostMediaDoc, PublicProfile } from '../../types/chess';
import {
  addPostComment,
  checkUserLikedPost,
  createCommunityPost,
  deleteCommunityPost,
  deletePostComment,
  fetchPostMedia,
  getCachedPostMedia,
  incrementPostShareCount,
  subscribeToPostComments,
  togglePostLike,
  updateCommunityPost,
} from '../../services/community';
import { formatRelativeTimeVi } from '../../utils/communityMedia';
import { getCountryFlag, getCountryLabel } from '../../utils/country';
import { PostMediaGallery } from './PostMediaGallery';
import { UserAvatar } from './UserAvatar';

interface PostCardProps {
  post: CommunityPost;
  currentProfile: PublicProfile | null;
  highlight?: boolean;
  onRequireLogin: () => void;
  showToast: (msg: string, type?: 'info' | 'success' | 'error') => void;
}

const PostCardInner: React.FC<PostCardProps> = ({
  post,
  currentProfile,
  highlight = false,
  onRequireLogin,
  showToast,
}) => {
  const expectedImageCount = post.imageCount > 0 ? post.imageCount : post.mediaCount;
  const cachedInitial = expectedImageCount > 0 ? getCachedPostMedia(post.id) : undefined;
  const [media, setMedia] = useState<CommunityPostMediaDoc[]>(cachedInitial ?? []);
  const [mediaLoading, setMediaLoading] = useState(
    expectedImageCount > 0 && (!cachedInitial || cachedInitial.length === 0),
  );
  const [liked, setLiked] = useState(false);
  const [likeBusy, setLikeBusy] = useState(false);
  const [localLikeOffset, setLocalLikeOffset] = useState(0);

  const [commentsOpen, setCommentsOpen] = useState(false);
  const [comments, setComments] = useState<CommunityComment[]>([]);
  const [commentText, setCommentText] = useState('');
  const [commentBusy, setCommentBusy] = useState(false);

  const [shareOpen, setShareOpen] = useState(false);
  const [shareCaption, setShareCaption] = useState('');
  const [sharing, setSharing] = useState(false);

  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState(post.title);
  const [editBody, setEditBody] = useState(post.body);
  const [editSaving, setEditSaving] = useState(false);

  const isAuthor = currentProfile?.uid === post.authorId;

  useEffect(() => {
    setEditTitle(post.title);
    setEditBody(post.body);
  }, [post.title, post.body]);

  useEffect(() => {
    setLocalLikeOffset(0);
  }, [post.likeCount]);

  useEffect(() => {
    let active = true;
    let retryTimer: number | undefined;

    if (expectedImageCount <= 0) {
      setMedia([]);
      setMediaLoading(false);
      return;
    }

    const cached = getCachedPostMedia(post.id);
    if (cached && cached.length >= expectedImageCount) {
      setMedia(cached);
      setMediaLoading(false);
      return;
    }
    if (cached && cached.length > 0) {
      setMedia(cached);
      setMediaLoading(false);
    } else {
      setMediaLoading(true);
    }

    // Fetch and retry briefly if Firestore batch writes for multi-photo posts are still landing
    const retryDelays = [450, 1100, 2200, 3800];
    const loadAttempt = (attempt: number) => {
      fetchPostMedia(post.id, expectedImageCount)
        .then((items) => {
          if (!active) return;
          if (items.length > 0) {
            setMedia(items);
            setMediaLoading(false);
          }
          if (items.length < expectedImageCount && attempt < retryDelays.length) {
            retryTimer = window.setTimeout(() => loadAttempt(attempt + 1), retryDelays[attempt]);
          } else {
            setMediaLoading(false);
          }
        })
        .catch(() => {
          if (!active) return;
          setMediaLoading(false);
        });
    };

    loadAttempt(0);
    return () => {
      active = false;
      if (retryTimer !== undefined) window.clearTimeout(retryTimer);
    };
  }, [post.id, expectedImageCount]);

  useEffect(() => {
    let active = true;
    if (!currentProfile) {
      setLiked(false);
      return;
    }
    checkUserLikedPost(post.id, currentProfile.uid).then((yes) => {
      if (active) setLiked(yes);
    });
    return () => {
      active = false;
    };
  }, [post.id, currentProfile]);

  useEffect(() => {
    if (!commentsOpen) return;
    const unsub = subscribeToPostComments(post.id, setComments);
    return () => unsub();
  }, [commentsOpen, post.id]);

  const handleToggleLike = async () => {
    if (!currentProfile) {
      onRequireLogin();
      return;
    }
    if (likeBusy) return;
    setLikeBusy(true);
    const prevLiked = liked;
    setLiked(!prevLiked);
    setLocalLikeOffset((x) => x + (prevLiked ? -1 : 1));
    try {
      const next = await togglePostLike({ post, actor: currentProfile });
      setLiked(next);
      setLocalLikeOffset(0);
    } catch (err) {
      setLiked(prevLiked);
      setLocalLikeOffset(0);
      showToast(err instanceof Error ? err.message : 'Không thể thả tim lúc này.', 'error');
    } finally {
      setLikeBusy(false);
    }
  };

  const handleSubmitComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentProfile) {
      onRequireLogin();
      return;
    }
    const clean = commentText.trim();
    if (!clean || commentBusy) return;
    setCommentBusy(true);
    try {
      await addPostComment({ post, actor: currentProfile, text: clean });
      setCommentText('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Không thể gửi bình luận.', 'error');
    } finally {
      setCommentBusy(false);
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    try {
      await deletePostComment(post.id, commentId);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Không thể xóa bình luận.', 'error');
    }
  };

  const handleCopyLink = async () => {
    const shareUrl = `${window.location.origin}${window.location.pathname}?post=${encodeURIComponent(post.id)}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      await incrementPostShareCount(post.id);
      showToast('Đã sao chép liên kết bài viết!', 'success');
    } catch {
      showToast('Không thể sao chép liên kết.', 'error');
    }
    setShareOpen(false);
  };

  const handleRepost = async () => {
    if (!currentProfile) {
      onRequireLogin();
      return;
    }
    setSharing(true);
    try {
      await createCommunityPost({
        author: currentProfile,
        title: shareCaption.trim() || `Chia sẻ: ${post.title}`,
        body: '',
        media: { images: [] },
        sharedFrom: {
          id: post.id,
          title: post.title,
          authorDisplayName: post.authorDisplayName,
          authorUsername: post.authorUsername,
          authorId: post.authorId,
        },
      });
      setShareCaption('');
      setShareOpen(false);
      showToast('Đã chia sẻ bài viết về Cộng đồng!', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Không thể chia sẻ bài viết.', 'error');
    } finally {
      setSharing(false);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = editTitle.trim();
    if (!cleanTitle) {
      showToast('Tiêu đề bài viết không được để trống.', 'error');
      return;
    }
    setEditSaving(true);
    try {
      await updateCommunityPost({
        postId: post.id,
        title: cleanTitle,
        body: editBody,
      });
      setEditing(false);
      showToast('Đã cập nhật bài viết!', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Không thể cập nhật bài viết.', 'error');
    } finally {
      setEditSaving(false);
    }
  };

  const handleDeletePost = async () => {
    setDeleting(true);
    try {
      await deleteCommunityPost(post.id);
      showToast('Đã xóa bài viết.', 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Không thể xóa bài viết.', 'error');
      setDeleting(false);
      setConfirmDelete(false);
    }
  };

  const displayedLikes = Math.max(0, post.likeCount + localLikeOffset);

  return (
    <article
      id={`post-${post.id}`}
      className={`rounded-2xl bg-[#0D1320]/90 border p-4 sm:p-6 space-y-4 transition-colors shadow-[0_6px_28px_rgba(0,0,0,0.22)] ${
        highlight ? 'border-[#4092FF]/70 ring-1 ring-[#4092FF]/35' : 'border-white/[0.07] hover:border-white/[0.11]'
      }`}
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <UserAvatar photoURL={post.authorPhotoURL} name={post.authorDisplayName} size="md" />
          <div className="min-w-0">
            <p className="text-[14.5px] font-semibold text-[#F4F2EE] flex items-center gap-1.5 flex-wrap leading-tight">
              <span className="truncate">{post.authorDisplayName}</span>
              <span className="text-xs leading-none" title={getCountryLabel(post.authorCountry)}>
                {getCountryFlag(post.authorCountry)}
              </span>
            </p>
            <p className="text-[12px] text-[#7D8798] truncate mt-0.5">
              @{post.authorUsername} · {formatRelativeTimeVi(post.createdAt)}
            </p>
          </div>
        </div>

        {isAuthor && !editing && (
          <div className="shrink-0 flex items-center gap-1">
            {confirmDelete ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="text-[11px] text-[#94A3B8] hover:text-white px-2.5 py-1 rounded-lg border border-white/10 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  onClick={handleDeletePost}
                  disabled={deleting}
                  className="text-[11px] font-semibold text-white bg-red-600 hover:bg-red-500 px-2.5 py-1 rounded-lg cursor-pointer disabled:opacity-50"
                >
                  {deleting ? 'Xóa...' : 'Xóa'}
                </button>
              </div>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setEditing(true)}
                  aria-label="Chỉnh sửa bài viết"
                  title="Chỉnh sửa bài viết"
                  className="p-2 rounded-lg text-[#6E788A] hover:text-[#CFE4FF] hover:bg-white/[0.06] transition-colors cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  aria-label="Xóa bài viết"
                  title="Xóa bài viết"
                  className="p-2 rounded-lg text-[#6E788A] hover:text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </>
            )}
          </div>
        )}
      </div>

      {/* Title & Body (or inline edit form) */}
      {editing ? (
        <form onSubmit={handleSaveEdit} className="space-y-2.5 rounded-xl bg-[#080D17] border border-white/[0.08] p-3.5">
          <input
            type="text"
            value={editTitle}
            onChange={(e) => setEditTitle(e.target.value)}
            maxLength={140}
            required
            placeholder="Tiêu đề bài viết"
            className="w-full rounded-lg bg-[#0D1320] border border-white/[0.1] focus:border-[#4092FF] focus:outline-none px-3.5 py-2 text-sm font-medium text-[#F4F2EE]"
          />
          <textarea
            value={editBody}
            onChange={(e) => setEditBody(e.target.value)}
            rows={3}
            maxLength={2000}
            placeholder="Nội dung chi tiết (không bắt buộc)..."
            className="w-full rounded-lg bg-[#0D1320] border border-white/[0.1] focus:border-[#4092FF] focus:outline-none px-3.5 py-2 text-sm text-[#D6DCE6] resize-y"
          />
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setEditing(false);
                setEditTitle(post.title);
                setEditBody(post.body);
              }}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs text-[#94A3B8] hover:text-white border border-white/[0.1] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              Hủy
            </button>
            <button
              type="submit"
              disabled={editSaving || !editTitle.trim()}
              className="ch-btn-primary inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              {editSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
              Lưu thay đổi
            </button>
          </div>
        </form>
      ) : (
        <div className="space-y-1.5">
          <h3 className="text-[16px] sm:text-[17px] font-semibold text-[#F4F2EE] leading-snug tracking-[-0.01em] break-words">
            {post.title}
          </h3>
          {post.body && (
            <p className="text-[14px] text-[#CBD3DF] leading-[1.65] whitespace-pre-wrap break-words">
              {post.body}
            </p>
          )}
        </div>
      )}

      {/* Repost / Shared Post preview */}
      {post.sharedPostId && post.sharedPostTitle && (
        <div className="rounded-xl bg-[#0B1120] border border-[#1E293B] p-3 space-y-1">
          <p className="text-[11.5px] text-[#7D8696] flex items-center gap-1.5">
            <Repeat2 className="w-3.5 h-3.5 text-[#6BB0FF]" />
            <span>
              Bài gốc của <strong className="text-[#CBD5E1]">{post.sharedPostAuthorName}</strong> (@{post.sharedPostAuthorUsername})
            </span>
          </p>
          <p className="text-sm font-semibold text-[#E2E8F0]">{post.sharedPostTitle}</p>
        </div>
      )}

      {/* Images */}
      <PostMediaGallery media={media} loading={mediaLoading} />

      {/* Counters row */}
      {(displayedLikes > 0 || post.commentCount > 0 || post.shareCount > 0) && (
        <div className="flex items-center justify-between text-xs text-[#848E9E] pt-1 tabular-nums">
          <span>
            {displayedLikes > 0 ? `${displayedLikes} lượt thích` : ''}
          </span>
          <div className="flex items-center gap-3">
            {post.commentCount > 0 && (
              <button
                type="button"
                onClick={() => setCommentsOpen(true)}
                className="hover:text-[#F8FAFC] cursor-pointer"
              >
                {post.commentCount} bình luận
              </button>
            )}
            {post.shareCount > 0 && <span>{post.shareCount} chia sẻ</span>}
          </div>
        </div>
      )}

      {/* Action Bar */}
      <div className="grid grid-cols-3 gap-1 pt-2 border-t border-white/[0.08]">
        <button
          type="button"
          onClick={handleToggleLike}
          disabled={likeBusy}
          className={`flex items-center justify-center gap-1.5 sm:gap-2 rounded-xl py-2.5 min-h-[42px] text-[12px] sm:text-[13px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
            liked
              ? 'text-[#F87171] bg-red-500/10'
              : 'text-[#94A3B8] hover:bg-white/[0.05] hover:text-[#F8FAFC]'
          }`}
        >
          <Heart className="w-4 h-4 shrink-0" fill={liked ? 'currentColor' : 'none'} />
          Thích
        </button>

        <button
          type="button"
          onClick={() => {
            if (!currentProfile && !commentsOpen) {
              setCommentsOpen(true);
              return;
            }
            setCommentsOpen((v) => !v);
          }}
          className={`flex items-center justify-center gap-1.5 sm:gap-2 rounded-xl py-2.5 min-h-[42px] text-[12px] sm:text-[13px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
            commentsOpen
              ? 'text-[#6BB0FF] bg-[#1D72F3]/10'
              : 'text-[#94A3B8] hover:bg-white/[0.05] hover:text-[#F8FAFC]'
          }`}
        >
          <MessageCircle className="w-4 h-4 shrink-0" />
          Bình luận
        </button>

        <button
          type="button"
          onClick={() => setShareOpen((v) => !v)}
          className={`flex items-center justify-center gap-1.5 sm:gap-2 rounded-xl py-2.5 min-h-[42px] text-[12px] sm:text-[13px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
            shareOpen
              ? 'text-[#34D399] bg-[#34D399]/10'
              : 'text-[#94A3B8] hover:bg-white/[0.05] hover:text-[#F8FAFC]'
          }`}
        >
          <Share2 className="w-4 h-4 shrink-0" />
          Chia sẻ
        </button>
      </div>

      {/* Share drawer */}
      {shareOpen && (
        <div className="rounded-xl bg-[#0B1120] border border-[#1E293B] p-3.5 space-y-2.5">
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={shareCaption}
              onChange={(e) => setShareCaption(e.target.value)}
              maxLength={140}
              placeholder="Thêm lời nhắn khi chia sẻ lại (không bắt buộc)..."
              className="flex-1 min-w-0 rounded-lg bg-[#070B14] border border-[#1E293B] focus:border-[#4092FF] focus:outline-none px-3 py-2 text-[15px] sm:text-xs text-[#F8FAFC] min-h-[42px] sm:min-h-[38px]"
            />
            <button
              type="button"
              onClick={handleRepost}
              disabled={sharing}
              className="ch-btn-primary rounded-lg px-3.5 py-2 min-h-[42px] sm:min-h-[38px] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {sharing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Repeat2 className="w-3.5 h-3.5" />}
              Chia sẻ ngay
            </button>
            <button
              type="button"
              onClick={handleCopyLink}
              className="ch-btn-ghost rounded-lg px-3.5 py-2 min-h-[42px] sm:min-h-[38px] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              Copy link
            </button>
          </div>
        </div>
      )}

      {/* Expandable Comments Drawer */}
      {commentsOpen && (
        <div className="space-y-3 pt-2 border-t border-white/[0.06]">
          <form onSubmit={handleSubmitComment} className="flex items-center gap-2">
            {currentProfile && (
              <UserAvatar photoURL={currentProfile.photoURL} name={currentProfile.displayName} size="xs" />
            )}
            <input
              type="text"
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              maxLength={800}
              placeholder={currentProfile ? 'Viết bình luận...' : 'Đăng nhập để bình luận...'}
              className="flex-1 rounded-full bg-[#080D17] border border-white/[0.09] focus:border-[#4092FF] focus:outline-none px-4 py-2 text-[15px] sm:text-xs text-[#F8FAFC] min-h-[42px]"
            />
            <button
              type="submit"
              disabled={commentBusy || !commentText.trim()}
              aria-label="Gửi bình luận"
              className="w-10 h-10 rounded-full bg-[#1D72F3] hover:bg-[#3B82F6] text-white flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-40"
            >
              {commentBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            </button>
          </form>

          {comments.length === 0 ? (
            <p className="text-xs text-[#64748B] text-center py-2">
              Chưa có bình luận nào. Hãy là người đầu tiên chia sẻ ý kiến!
            </p>
          ) : (
            <div className="space-y-2.5 max-h-[320px] overflow-y-auto ch-scroll pr-1">
              {comments.map((c) => {
                const canDelete = currentProfile && (c.authorId === currentProfile.uid || isAuthor);
                return (
                  <div key={c.id} className="flex items-start gap-2.5">
                    <UserAvatar photoURL={c.authorPhotoURL} name={c.authorDisplayName} size="xs" />
                    <div className="flex-1 min-w-0">
                      <div className="rounded-xl bg-[#0B1120] border border-[#1E293B] px-3 py-2">
                        <p className="text-xs font-semibold text-[#F8FAFC] flex items-center gap-1.5 flex-wrap">
                          <span>{c.authorDisplayName}</span>
                          <span className="text-[11px]">{getCountryFlag(c.authorCountry)}</span>
                          <span className="font-normal text-[#64748B]">@{c.authorUsername}</span>
                        </p>
                        <p className="text-[13px] text-[#CBD5E1] mt-0.5 whitespace-pre-wrap break-words">
                          {c.text}
                        </p>
                      </div>
                      <div className="flex items-center gap-3 px-2 pt-1 text-[11px] text-[#64748B]">
                        <span>{formatRelativeTimeVi(c.createdAt)}</span>
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => handleDeleteComment(c.id)}
                            className="hover:text-red-400 cursor-pointer"
                          >
                            Xóa
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </article>
  );
};

export const PostCard = React.memo(PostCardInner);

