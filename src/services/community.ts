import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { getDownloadURL, ref as storageRef, uploadBytesResumable } from 'firebase/storage';
import type {
  CommunityComment,
  CommunityNotification,
  CommunityNotificationKind,
  CommunityPost,
  CommunityPostMediaDoc,
  DirectChatMessage,
  DirectChatThread,
  FriendRequestDoc,
  FriendshipDoc,
  FriendSummary,
  PublicProfile,
} from '../types/chess';
import { isSafePhotoUrl, normalizeCountryCode } from '../utils/country';
import {
  classifyVideoUrl,
  makeFriendPairId,
  matchesUserSearch,
  MAX_POST_IMAGES,
  MAX_POST_MEDIA_TOTAL,
  MAX_POST_VIDEOS,
  sortPairUids,
  validateLargeVideoFile,
} from '../utils/communityMedia';
import { db, handleFirestoreError, OperationType, storage } from './firebase';

function toMillis(val: unknown): number {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (
    val &&
    typeof val === 'object' &&
    'toMillis' in val &&
    typeof (val as { toMillis: () => number }).toMillis === 'function'
  ) {
    return (val as { toMillis: () => number }).toMillis();
  }
  return Date.now();
}

function safeAuthorPhoto(raw?: string): string {
  const clean = (raw ?? '').trim();
  return isSafePhotoUrl(clean) ? clean : '';
}

function mapPostDoc(id: string, d: Record<string, unknown>): CommunityPost {
  return {
    id,
    authorId: String(d.authorId ?? ''),
    authorUsername: String(d.authorUsername ?? 'player'),
    authorDisplayName: String(d.authorDisplayName ?? 'Kỳ thủ'),
    authorPhotoURL: String(d.authorPhotoURL ?? ''),
    authorCountry: normalizeCountryCode(typeof d.authorCountry === 'string' ? d.authorCountry : 'VN'),
    title: String(d.title ?? ''),
    body: String(d.body ?? ''),
    mediaCount: Number(d.mediaCount ?? 0),
    imageCount: Number(d.imageCount ?? 0),
    videoCount: Number(d.videoCount ?? 0),
    hasVideo: Boolean(d.hasVideo),
    sharedPostId: typeof d.sharedPostId === 'string' ? d.sharedPostId : undefined,
    sharedPostTitle: typeof d.sharedPostTitle === 'string' ? d.sharedPostTitle : undefined,
    sharedPostAuthorName: typeof d.sharedPostAuthorName === 'string' ? d.sharedPostAuthorName : undefined,
    sharedPostAuthorUsername: typeof d.sharedPostAuthorUsername === 'string' ? d.sharedPostAuthorUsername : undefined,
    likeCount: Math.max(0, Number(d.likeCount ?? 0)),
    commentCount: Math.max(0, Number(d.commentCount ?? 0)),
    shareCount: Math.max(0, Number(d.shareCount ?? 0)),
    createdAt: toMillis(d.createdAt),
    updatedAt: toMillis(d.updatedAt),
  };
}

function mapFriendRequestDoc(id: string, d: Record<string, unknown>): FriendRequestDoc {
  return {
    pairId: String(d.pairId ?? id),
    fromUid: String(d.fromUid ?? ''),
    toUid: String(d.toUid ?? ''),
    fromUsername: String(d.fromUsername ?? 'player'),
    fromDisplayName: String(d.fromDisplayName ?? 'Kỳ thủ'),
    fromPhotoURL: String(d.fromPhotoURL ?? ''),
    fromCountry: normalizeCountryCode(typeof d.fromCountry === 'string' ? d.fromCountry : 'VN'),
    toUsername: String(d.toUsername ?? 'player'),
    toDisplayName: String(d.toDisplayName ?? 'Kỳ thủ'),
    toPhotoURL: String(d.toPhotoURL ?? ''),
    toCountry: normalizeCountryCode(typeof d.toCountry === 'string' ? d.toCountry : 'VN'),
    status: d.status === 'accepted' ? 'accepted' : 'pending',
    createdAt: toMillis(d.createdAt),
    updatedAt: toMillis(d.updatedAt),
  };
}

function mapFriendshipToSummary(d: Record<string, unknown>, id: string, myUid: string): FriendSummary {
  const userA = String(d.userA ?? '');
  const isMeA = userA === myUid;
  return {
    pairId: String(d.pairId ?? id),
    uid: isMeA ? String(d.userB ?? '') : userA,
    username: isMeA ? String(d.userBUsername ?? 'player') : String(d.userAUsername ?? 'player'),
    displayName: isMeA ? String(d.userBName ?? 'Kỳ thủ') : String(d.userAName ?? 'Kỳ thủ'),
    photoURL: isMeA ? String(d.userBPhotoURL ?? '') : String(d.userAPhotoURL ?? ''),
    country: normalizeCountryCode(
      isMeA
        ? typeof d.userBCountry === 'string'
          ? d.userBCountry
          : 'VN'
        : typeof d.userACountry === 'string'
        ? d.userACountry
        : 'VN',
    ),
    since: toMillis(d.createdAt),
  };
}

function makeSimpleId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

// ---------------------------------------------------------------------------
// Notifications
// ---------------------------------------------------------------------------

export async function createCommunityNotification(params: {
  recipientUid: string;
  actor: PublicProfile;
  kind: CommunityNotificationKind;
  postId?: string;
  postTitle?: string;
  preview?: string;
}): Promise<void> {
  if (!params.recipientUid || params.recipientUid === params.actor.uid) return;
  try {
    const notifId = makeSimpleId('n');
    const payload: Record<string, unknown> = {
      kind: params.kind,
      actorId: params.actor.uid,
      actorUsername: params.actor.username.slice(0, 24),
      actorDisplayName: (params.actor.displayName || params.actor.username).slice(0, 60),
      actorPhotoURL: safeAuthorPhoto(params.actor.photoURL),
      actorCountry: normalizeCountryCode(params.actor.country),
      read: false,
      createdAt: serverTimestamp(),
    };
    if (params.postId) payload.postId = params.postId.slice(0, 128);
    if (params.postTitle) payload.postTitle = params.postTitle.slice(0, 140);
    if (params.preview) payload.preview = params.preview.slice(0, 160);
    await setDoc(doc(db, 'users', params.recipientUid, 'notifications', notifId), payload);
  } catch (err) {
    console.warn('Notification create warning:', err instanceof Error ? err.message : String(err));
  }
}

export function subscribeToNotifications(
  uid: string,
  cb: (items: CommunityNotification[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const q = query(
    collection(db, 'users', uid, 'notifications'),
    orderBy('createdAt', 'desc'),
    limit(60),
  );
  return onSnapshot(
    q,
    (snap) => {
      cb(
        snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            kind: (data.kind as CommunityNotificationKind) ?? 'like',
            actorId: String(data.actorId ?? ''),
            actorUsername: String(data.actorUsername ?? 'player'),
            actorDisplayName: String(data.actorDisplayName ?? 'Kỳ thủ'),
            actorPhotoURL: String(data.actorPhotoURL ?? ''),
            actorCountry: normalizeCountryCode(typeof data.actorCountry === 'string' ? data.actorCountry : 'VN'),
            postId: typeof data.postId === 'string' ? data.postId : undefined,
            postTitle: typeof data.postTitle === 'string' ? data.postTitle : undefined,
            preview: typeof data.preview === 'string' ? data.preview : undefined,
            read: Boolean(data.read),
            createdAt: toMillis(data.createdAt),
          };
        }),
      );
    },
    (err) => {
      console.warn('Notifications snapshot error:', err.message);
      onError?.(err);
    },
  );
}

export async function markNotificationRead(uid: string, notifId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid, 'notifications', notifId), { read: true });
  } catch (err) {
    console.warn('Mark read warning:', err instanceof Error ? err.message : String(err));
  }
}

export async function markAllNotificationsRead(uid: string, unreadIds: string[]): Promise<void> {
  if (unreadIds.length === 0) return;
  try {
    const batch = writeBatch(db);
    for (const id of unreadIds.slice(0, 100)) {
      batch.update(doc(db, 'users', uid, 'notifications', id), { read: true });
    }
    await batch.commit();
  } catch (err) {
    console.warn('Mark all read warning:', err instanceof Error ? err.message : String(err));
  }
}

// ---------------------------------------------------------------------------
// Community Feed Posts & Media
// ---------------------------------------------------------------------------

export interface NewPostMediaDraft {
  images: Array<{
    dataUrl: string;
    mime: 'image/webp' | 'image/jpeg';
    width: number;
    height: number;
  }>;
  videoFiles: Array<{
    videoId: string;
    mime: 'video/mp4' | 'video/webm' | 'video/quicktime';
    chunks: string[];
  }>;
  largeVideoFiles?: File[];
  videoUrls: Array<{
    url: string;
    provider: 'youtube' | 'direct';
  }>;
}

function mapStorageUploadError(err: unknown): string {
  const code =
    err && typeof err === 'object' && 'code' in err ? String((err as { code?: unknown }).code ?? '') : '';
  if (
    code === 'storage/unauthorized' ||
    code === 'storage/unauthenticated' ||
    code === 'storage/bucket-not-found' ||
    code === 'storage/project-not-found' ||
    code === 'storage/unknown'
  ) {
    return 'Dự án Firebase hiện chưa bật Firebase Storage (hoặc chưa cấu hình quyền tải lên) để lưu trực tiếp video lớn tới 1 GB. Vui lòng bật Storage trong Firebase Console (gói Blaze), hoặc tạm thời đăng video dài bằng Link YouTube / video ngắn ≤ 2 MB.';
  }
  if (code === 'storage/canceled') {
    return 'Đã hủy tải video lên.';
  }
  if (code === 'storage/retry-limit-exceeded') {
    return 'Kết nối mạng bị gián đoạn khi tải video lớn. Vui lòng thử lại khi mạng ổn định hơn.';
  }
  return err instanceof Error ? err.message : 'Không thể tải video lên lúc này.';
}

export function uploadLargeCommunityVideo(params: {
  uid: string;
  postId: string;
  file: File;
  index: number;
  onPercent?: (percent: number) => void;
}): Promise<string> {
  const check = validateLargeVideoFile(params.file);
  if (!check.ok) {
    return Promise.reject(new Error(check.error || 'Tệp video không hợp lệ.'));
  }

  const ext = params.file.type === 'video/webm' ? 'webm' : params.file.type === 'video/quicktime' ? 'mov' : 'mp4';
  const safePath = `communityVideos/${params.uid}/${params.postId}/v${params.index}_${Date.now()}.${ext}`;
  const ref = storageRef(storage, safePath);

  return new Promise((resolve, reject) => {
    const task = uploadBytesResumable(ref, params.file, {
      contentType: params.file.type || 'video/mp4',
    });

    task.on(
      'state_changed',
      (snap) => {
        if (snap.totalBytes > 0) {
          params.onPercent?.(Math.min(100, Math.round((snap.bytesTransferred / snap.totalBytes) * 100)));
        }
      },
      (err) => {
        reject(new Error(mapStorageUploadError(err)));
      },
      async () => {
        try {
          const downloadUrl = await getDownloadURL(task.snapshot.ref);
          if (downloadUrl.length > 500) {
            reject(new Error('Đường dẫn video sau khi tải lên quá dài.'));
            return;
          }
          resolve(downloadUrl);
        } catch (err) {
          reject(new Error(mapStorageUploadError(err)));
        }
      },
    );
  });
}

export async function createCommunityPost(params: {
  author: PublicProfile;
  title: string;
  body?: string;
  media: NewPostMediaDraft;
  onProgress?: (label: string) => void;
  sharedFrom?: Pick<CommunityPost, 'id' | 'title' | 'authorDisplayName' | 'authorUsername' | 'authorId'>;
}): Promise<string> {
  const cleanTitle = params.title.trim().slice(0, 140);
  if (!cleanTitle) {
    throw new Error('Vui lòng nhập tiêu đề bài viết.');
  }
  const cleanBody = (params.body ?? '').trim().slice(0, 2000);
  const largeVideos = params.media.largeVideoFiles ?? [];
  const imageCount = params.media.images.length;
  const videoCount = params.media.videoFiles.length + largeVideos.length + params.media.videoUrls.length;
  const mediaCount = imageCount + videoCount;
  if (imageCount > MAX_POST_IMAGES) throw new Error(`Tối đa ${MAX_POST_IMAGES} hình ảnh mỗi bài viết.`);
  if (videoCount > MAX_POST_VIDEOS) throw new Error(`Tối đa ${MAX_POST_VIDEOS} video mỗi bài viết.`);
  if (mediaCount > MAX_POST_MEDIA_TOTAL) throw new Error(`Tối đa ${MAX_POST_MEDIA_TOTAL} tệp mỗi bài viết.`);

  const postId = makeSimpleId('post');
  const postRef = doc(db, 'communityPosts', postId);

  // 0. Upload large (>2MB, <=1GB) videos to Firebase Storage BEFORE creating post doc
  // so no empty/orphan post is left behind if Storage is not enabled yet.
  const uploadedStorageVideoUrls: string[] = [];
  for (let i = 0; i < largeVideos.length; i += 1) {
    const file = largeVideos[i];
    params.onProgress?.(
      largeVideos.length > 1
        ? `Đang tải video ${i + 1}/${largeVideos.length} (0%)...`
        : 'Đang tải video (0%)...',
    );
    const url = await uploadLargeCommunityVideo({
      uid: params.author.uid,
      postId,
      file,
      index: i,
      onPercent: (pct) => {
        params.onProgress?.(
          largeVideos.length > 1
            ? `Đang tải video ${i + 1}/${largeVideos.length} (${pct}%)...`
            : `Đang tải video (${pct}%)...`,
        );
      },
    });
    uploadedStorageVideoUrls.push(url);
  }

  const payload: Record<string, unknown> = {
    authorId: params.author.uid,
    authorUsername: params.author.username.slice(0, 24),
    authorDisplayName: (params.author.displayName || params.author.username).slice(0, 60),
    authorPhotoURL: safeAuthorPhoto(params.author.photoURL),
    authorCountry: normalizeCountryCode(params.author.country),
    title: cleanTitle,
    body: cleanBody,
    mediaCount,
    imageCount,
    videoCount,
    hasVideo: videoCount > 0,
    likeCount: 0,
    commentCount: 0,
    shareCount: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (params.sharedFrom) {
    payload.sharedPostId = params.sharedFrom.id.slice(0, 128);
    payload.sharedPostTitle = params.sharedFrom.title.slice(0, 140);
    payload.sharedPostAuthorName = params.sharedFrom.authorDisplayName.slice(0, 60);
    payload.sharedPostAuthorUsername = params.sharedFrom.authorUsername.slice(0, 24);
  }

  try {
    params.onProgress?.('Đang tạo bài viết...');
    // 1. Create parent post doc first so media subcollection rules can verify authorId
    await setDoc(postRef, payload);

    // 2. Write images in parallel batches of 6 for fast multi-image uploads
    const IMAGE_BATCH = 6;
    let doneImages = 0;
    for (let start = 0; start < params.media.images.length; start += IMAGE_BATCH) {
      const slice = params.media.images.slice(start, start + IMAGE_BATCH);
      await Promise.all(
        slice.map((img, idx) => {
          const order = start + idx;
          return setDoc(doc(db, 'communityPosts', postId, 'media', `img_${order}`), {
            kind: 'image',
            order,
            mime: img.mime,
            dataUrl: img.dataUrl,
            width: img.width,
            height: img.height,
          });
        }),
      );
      doneImages += slice.length;
      if (params.media.images.length > 1) {
        params.onProgress?.(`Đang tải ảnh ${doneImages}/${params.media.images.length}...`);
      }
    }

    let order = params.media.images.length;

    for (const vid of params.media.videoFiles) {
      const totalChunks = vid.chunks.length;
      for (let i = 0; i < totalChunks; i += 1) {
        const mediaId = `vid_${order}_c${i}`;
        await setDoc(doc(db, 'communityPosts', postId, 'media', mediaId), {
          kind: 'video_chunk',
          order,
          videoId: vid.videoId,
          mime: vid.mime,
          chunkIndex: i,
          totalChunks,
          data: vid.chunks[i],
        });
      }
      order += 1;
    }

    for (const storageUrl of uploadedStorageVideoUrls) {
      await setDoc(doc(db, 'communityPosts', postId, 'media', `vs_${order}`), {
        kind: 'video_url',
        order,
        url: storageUrl,
        provider: 'direct',
      });
      order += 1;
    }

    for (const vu of params.media.videoUrls) {
      const checked = classifyVideoUrl(vu.url);
      if (!checked) continue;
      const mediaId = `vurl_${order}`;
      await setDoc(doc(db, 'communityPosts', postId, 'media', mediaId), {
        kind: 'video_url',
        order,
        url: checked.url,
        provider: checked.provider,
      });
      order += 1;
    }

    // 3. If reposting another post, increment original shareCount & notify author
    if (params.sharedFrom) {
      try {
        await runTransaction(db, async (tx) => {
          const origRef = doc(db, 'communityPosts', params.sharedFrom!.id);
          const origSnap = await tx.get(origRef);
          if (!origSnap.exists()) return;
          const nextShares = Number(origSnap.data().shareCount ?? 0) + 1;
          tx.update(origRef, { shareCount: nextShares });
        });
      } catch {
        // Ignore if original post was deleted
      }
      await createCommunityNotification({
        recipientUid: params.sharedFrom.authorId,
        actor: params.author,
        kind: 'share',
        postId: params.sharedFrom.id,
        postTitle: params.sharedFrom.title,
        preview: cleanTitle,
      });
    }

    return postId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `communityPosts/${postId}`);
  }
}

export function subscribeToCommunityPosts(
  cb: (posts: CommunityPost[]) => void,
  onError?: (err: Error) => void,
  maxPosts = 40,
): Unsubscribe {
  const q = query(
    collection(db, 'communityPosts'),
    orderBy('createdAt', 'desc'),
    limit(maxPosts),
  );
  return onSnapshot(
    q,
    (snap) => {
      cb(snap.docs.map((d) => mapPostDoc(d.id, d.data())));
    },
    (err) => {
      console.warn('Community posts snapshot error:', err.message);
      onError?.(err);
    },
  );
}

export async function fetchPostMedia(postId: string): Promise<CommunityPostMediaDoc[]> {
  try {
    const snap = await getDocs(collection(db, 'communityPosts', postId, 'media'));
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          kind: (data.kind as CommunityPostMediaDoc['kind']) ?? 'image',
          order: Number(data.order ?? 0),
          mime: typeof data.mime === 'string' ? data.mime : undefined,
          dataUrl: typeof data.dataUrl === 'string' ? data.dataUrl : undefined,
          width: typeof data.width === 'number' ? data.width : undefined,
          height: typeof data.height === 'number' ? data.height : undefined,
          videoId: typeof data.videoId === 'string' ? data.videoId : undefined,
          chunkIndex: typeof data.chunkIndex === 'number' ? data.chunkIndex : undefined,
          totalChunks: typeof data.totalChunks === 'number' ? data.totalChunks : undefined,
          data: typeof data.data === 'string' ? data.data : undefined,
          url: typeof data.url === 'string' ? data.url : undefined,
          provider: data.provider === 'youtube' || data.provider === 'direct' ? data.provider : undefined,
        };
      })
      .sort((a, b) => a.order - b.order || (a.chunkIndex ?? 0) - (b.chunkIndex ?? 0));
  } catch (err) {
    console.warn('Post media fetch warning:', err instanceof Error ? err.message : String(err));
    return [];
  }
}

export async function deleteCommunityPost(postId: string): Promise<void> {
  try {
    const mediaSnap = await getDocs(collection(db, 'communityPosts', postId, 'media')).catch(() => null);
    if (mediaSnap && !mediaSnap.empty) {
      const docs = mediaSnap.docs;
      for (let i = 0; i < docs.length; i += 400) {
        const batch = writeBatch(db);
        docs.slice(i, i + 400).forEach((d) => batch.delete(d.ref));
        await batch.commit().catch(() => {});
      }
    }
    await deleteDoc(doc(db, 'communityPosts', postId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `communityPosts/${postId}`);
  }
}

export function subscribeToUserCommunityPosts(
  authorUid: string,
  cb: (posts: CommunityPost[]) => void,
  onError?: (err: Error) => void,
  maxPosts = 60,
): Unsubscribe {
  const q = query(
    collection(db, 'communityPosts'),
    where('authorId', '==', authorUid),
    limit(maxPosts),
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => mapPostDoc(d.id, d.data()))
        .sort((a, b) => b.createdAt - a.createdAt);
      cb(items);
    },
    (err) => {
      console.warn('User community posts snapshot error:', err.message);
      onError?.(err);
    },
  );
}

export async function updateCommunityPost(params: {
  postId: string;
  title: string;
  body: string;
}): Promise<void> {
  const cleanTitle = params.title.trim().slice(0, 140);
  if (!cleanTitle) {
    throw new Error('Tiêu đề bài viết không được để trống.');
  }
  const cleanBody = params.body.trim().slice(0, 2000);
  try {
    await updateDoc(doc(db, 'communityPosts', params.postId), {
      title: cleanTitle,
      body: cleanBody,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `communityPosts/${params.postId}`);
  }
}

export async function checkUserLikedPost(postId: string, uid: string): Promise<boolean> {
  try {
    const snap = await getDoc(doc(db, 'communityPosts', postId, 'likes', uid));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function togglePostLike(params: {
  post: CommunityPost;
  actor: PublicProfile;
}): Promise<boolean> {
  const postRef = doc(db, 'communityPosts', params.post.id);
  const likeRef = doc(db, 'communityPosts', params.post.id, 'likes', params.actor.uid);
  try {
    const nowLiked = await runTransaction(db, async (tx) => {
      const [postSnap, likeSnap] = await Promise.all([tx.get(postRef), tx.get(likeRef)]);
      if (!postSnap.exists()) throw new Error('Bài viết không còn tồn tại.');
      const currentLikes = Math.max(0, Number(postSnap.data().likeCount ?? 0));
      if (likeSnap.exists()) {
        tx.delete(likeRef);
        tx.update(postRef, { likeCount: Math.max(0, currentLikes - 1) });
        return false;
      }
      tx.set(likeRef, {
        uid: params.actor.uid,
        displayName: (params.actor.displayName || params.actor.username).slice(0, 60),
        username: params.actor.username.slice(0, 24),
        createdAt: serverTimestamp(),
      });
      tx.update(postRef, { likeCount: currentLikes + 1 });
      return true;
    });

    if (nowLiked) {
      await createCommunityNotification({
        recipientUid: params.post.authorId,
        actor: params.actor,
        kind: 'like',
        postId: params.post.id,
        postTitle: params.post.title,
      });
    }
    return nowLiked;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `communityPosts/${params.post.id}/likes/${params.actor.uid}`);
  }
}

export function subscribeToPostComments(
  postId: string,
  cb: (comments: CommunityComment[]) => void,
): Unsubscribe {
  const q = query(
    collection(db, 'communityPosts', postId, 'comments'),
    orderBy('createdAt', 'asc'),
    limit(100),
  );
  return onSnapshot(
    q,
    (snap) => {
      cb(
        snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            authorId: String(data.authorId ?? ''),
            authorUsername: String(data.authorUsername ?? 'player'),
            authorDisplayName: String(data.authorDisplayName ?? 'Kỳ thủ'),
            authorPhotoURL: String(data.authorPhotoURL ?? ''),
            authorCountry: normalizeCountryCode(typeof data.authorCountry === 'string' ? data.authorCountry : 'VN'),
            text: String(data.text ?? ''),
            createdAt: toMillis(data.createdAt),
          };
        }),
      );
    },
    (err) => {
      console.warn('Comments snapshot error:', err.message);
    },
  );
}

export async function addPostComment(params: {
  post: CommunityPost;
  actor: PublicProfile;
  text: string;
}): Promise<void> {
  const cleanText = params.text.trim().slice(0, 800);
  if (!cleanText) return;
  const commentId = makeSimpleId('c');
  const postRef = doc(db, 'communityPosts', params.post.id);
  const commentRef = doc(db, 'communityPosts', params.post.id, 'comments', commentId);

  try {
    await runTransaction(db, async (tx) => {
      const postSnap = await tx.get(postRef);
      if (!postSnap.exists()) throw new Error('Bài viết không còn tồn tại.');
      const nextCount = Math.max(0, Number(postSnap.data().commentCount ?? 0)) + 1;
      tx.set(commentRef, {
        authorId: params.actor.uid,
        authorUsername: params.actor.username.slice(0, 24),
        authorDisplayName: (params.actor.displayName || params.actor.username).slice(0, 60),
        authorPhotoURL: safeAuthorPhoto(params.actor.photoURL),
        authorCountry: normalizeCountryCode(params.actor.country),
        text: cleanText,
        createdAt: serverTimestamp(),
      });
      tx.update(postRef, { commentCount: nextCount });
    });

    await createCommunityNotification({
      recipientUid: params.post.authorId,
      actor: params.actor,
      kind: 'comment',
      postId: params.post.id,
      postTitle: params.post.title,
      preview: cleanText.slice(0, 140),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `communityPosts/${params.post.id}/comments`);
  }
}

export async function deletePostComment(postId: string, commentId: string): Promise<void> {
  const postRef = doc(db, 'communityPosts', postId);
  const commentRef = doc(db, 'communityPosts', postId, 'comments', commentId);
  try {
    await runTransaction(db, async (tx) => {
      const [postSnap, cSnap] = await Promise.all([tx.get(postRef), tx.get(commentRef)]);
      if (!cSnap.exists()) return;
      tx.delete(commentRef);
      if (postSnap.exists()) {
        const nextCount = Math.max(0, Number(postSnap.data().commentCount ?? 0) - 1);
        tx.update(postRef, { commentCount: nextCount });
      }
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `communityPosts/${postId}/comments/${commentId}`);
  }
}

export async function incrementPostShareCount(postId: string): Promise<void> {
  try {
    const postRef = doc(db, 'communityPosts', postId);
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(postRef);
      if (!snap.exists()) return;
      tx.update(postRef, { shareCount: Math.max(0, Number(snap.data().shareCount ?? 0)) + 1 });
    });
  } catch {
    // Non-fatal
  }
}

// ---------------------------------------------------------------------------
// Friend Search, Friend Requests & Friendships
// ---------------------------------------------------------------------------

export async function searchUsersByUsername(
  searchText: string,
  excludeUid?: string,
): Promise<PublicProfile[]> {
  const rawClean = searchText.trim().toLowerCase().replace(/^@/, '');
  if (!rawClean) return [];

  const resultsMap = new Map<string, PublicProfile>();

  const toPublicProfile = (d: Record<string, unknown>, id: string): PublicProfile => ({
    uid: String(d.uid ?? id),
    username: String(d.username ?? 'player'),
    displayName: String(d.displayName ?? d.username ?? 'Kỳ thủ'),
    photoURL: String(d.photoURL ?? ''),
    country: normalizeCountryCode(typeof d.country === 'string' ? d.country : 'VN'),
    createdAt: toMillis(d.createdAt),
    rating: Number(d.rating ?? 1200),
    highestRating: Number(d.highestRating ?? 1200),
    bullet: (d.bullet as PublicProfile['bullet']) ?? { rating: 1200, highest: 1200, games: 0, wins: 0, draws: 0, losses: 0 },
    blitz: (d.blitz as PublicProfile['blitz']) ?? { rating: 1200, highest: 1200, games: 0, wins: 0, draws: 0, losses: 0 },
    rapid: (d.rapid as PublicProfile['rapid']) ?? { rating: 1200, highest: 1200, games: 0, wins: 0, draws: 0, losses: 0 },
    totalGames: Number(d.totalGames ?? 0),
    rankedGames: Number(d.rankedGames ?? 0),
    wins: Number(d.wins ?? 0),
    draws: Number(d.draws ?? 0),
    losses: Number(d.losses ?? 0),
    currentStreak: Number(d.currentStreak ?? 0),
    bestStreak: Number(d.bestStreak ?? 0),
    strongestAiDefeated: Number(d.strongestAiDefeated ?? 0),
    isPublic: Boolean(d.isPublic ?? true),
  });

  // 1. Exact username lookup via /usernames/{normalized}
  if (/^[a-z0-9_]{3,24}$/.test(rawClean)) {
    try {
      const claimSnap = await getDoc(doc(db, 'usernames', rawClean));
      if (claimSnap.exists()) {
        const targetUid = String(claimSnap.data().uid ?? '');
        if (targetUid && targetUid !== excludeUid) {
          const profSnap = await getDoc(doc(db, 'publicProfiles', targetUid));
          if (profSnap.exists() && profSnap.data().isPublic === true) {
            resultsMap.set(targetUid, toPublicProfile(profSnap.data(), targetUid));
          }
        }
      }
    } catch {
      // Ignore lookup error and continue with publicProfiles search
    }
  }

  // 2. Partial username / displayName search across public profiles
  try {
    const q = query(
      collection(db, 'publicProfiles'),
      where('isPublic', '==', true),
      limit(100),
    );
    const snap = await getDocs(q);
    for (const d of snap.docs) {
      if (d.id === excludeUid) continue;
      if (resultsMap.has(d.id)) continue;
      const prof = toPublicProfile(d.data(), d.id);
      if (matchesUserSearch(prof, rawClean)) {
        resultsMap.set(d.id, prof);
      }
    }
  } catch (err) {
    console.warn('Search users warning:', err instanceof Error ? err.message : String(err));
  }

  return Array.from(resultsMap.values()).slice(0, 25);
}

export async function sendFriendRequest(
  me: PublicProfile,
  target: Pick<PublicProfile, 'uid' | 'username' | 'displayName' | 'photoURL' | 'country'>,
): Promise<void> {
  if (me.uid === target.uid) throw new Error('Bạn không thể tự kết bạn với chính mình.');
  const pairId = makeFriendPairId(me.uid, target.uid);
  const reqRef = doc(db, 'friendRequests', pairId);
  const fsRef = doc(db, 'friendships', pairId);

  try {
    const [reqSnap, fsSnap] = await Promise.all([getDoc(reqRef), getDoc(fsRef)]);
    if (fsSnap.exists()) {
      throw new Error('Hai bạn đã là bạn bè.');
    }
    if (reqSnap.exists()) {
      const existing = reqSnap.data();
      if (existing.status === 'pending') {
        if (existing.fromUid === me.uid) {
          throw new Error('Bạn đã gửi lời mời kết bạn cho người này rồi.');
        }
        throw new Error('Người này đã gửi lời mời kết bạn cho bạn. Hãy vào mục Lời mời để chấp nhận!');
      }
    }

    await setDoc(reqRef, {
      pairId,
      fromUid: me.uid,
      toUid: target.uid,
      fromUsername: me.username.slice(0, 24),
      fromDisplayName: (me.displayName || me.username).slice(0, 60),
      fromPhotoURL: safeAuthorPhoto(me.photoURL),
      fromCountry: normalizeCountryCode(me.country),
      toUsername: target.username.slice(0, 24),
      toDisplayName: (target.displayName || target.username).slice(0, 60),
      toPhotoURL: safeAuthorPhoto(target.photoURL),
      toCountry: normalizeCountryCode(target.country),
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await createCommunityNotification({
      recipientUid: target.uid,
      actor: me,
      kind: 'friend_request',
      preview: `@${me.username} muốn kết bạn với bạn`,
    });
  } catch (err) {
    if (
      err instanceof Error &&
      (err.message.includes('bạn bè') ||
        err.message.includes('lời mời') ||
        err.message.includes('tự kết bạn'))
    ) {
      throw err;
    }
    handleFirestoreError(err, OperationType.CREATE, `friendRequests/${pairId}`);
  }
}

export async function acceptFriendRequest(me: PublicProfile, req: FriendRequestDoc): Promise<void> {
  if (req.toUid !== me.uid) throw new Error('Chỉ người nhận mới có thể chấp nhận lời mời.');
  const pairId = makeFriendPairId(req.fromUid, req.toUid);
  const [userA, userB] = sortPairUids(req.fromUid, req.toUid);
  const isMeA = userA === me.uid;

  const reqRef = doc(db, 'friendRequests', pairId);
  const fsRef = doc(db, 'friendships', pairId);

  const fsPayload: Record<string, unknown> = {
    pairId,
    userA,
    userB,
    users: [userA, userB],
    userAName: isMeA ? (me.displayName || me.username).slice(0, 60) : req.fromDisplayName.slice(0, 60),
    userAUsername: isMeA ? me.username.slice(0, 24) : req.fromUsername.slice(0, 24),
    userAPhotoURL: isMeA ? safeAuthorPhoto(me.photoURL) : safeAuthorPhoto(req.fromPhotoURL),
    userACountry: isMeA ? normalizeCountryCode(me.country) : normalizeCountryCode(req.fromCountry),
    userBName: isMeA ? req.fromDisplayName.slice(0, 60) : (me.displayName || me.username).slice(0, 60),
    userBUsername: isMeA ? req.fromUsername.slice(0, 24) : me.username.slice(0, 24),
    userBPhotoURL: isMeA ? safeAuthorPhoto(req.fromPhotoURL) : safeAuthorPhoto(me.photoURL),
    userBCountry: isMeA ? normalizeCountryCode(req.fromCountry) : normalizeCountryCode(me.country),
    createdAt: serverTimestamp(),
  };

  try {
    await runTransaction(db, async (tx) => {
      const latestReq = await tx.get(reqRef);
      if (!latestReq.exists() || latestReq.data().status !== 'pending') {
        throw new Error('Lời mời kết bạn không còn hiệu lực.');
      }
      tx.update(reqRef, {
        status: 'accepted',
        updatedAt: serverTimestamp(),
      });
      tx.set(fsRef, fsPayload);
    });

    await createCommunityNotification({
      recipientUid: req.fromUid,
      actor: me,
      kind: 'friend_accepted',
      preview: `Đã chấp nhận lời mời kết bạn của bạn`,
    });
  } catch (err) {
    if (err instanceof Error && err.message.includes('không còn hiệu lực')) throw err;
    handleFirestoreError(err, OperationType.WRITE, `friendships/${pairId}`);
  }
}

export async function cancelOrDeclineFriendRequest(pairId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'friendRequests', pairId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `friendRequests/${pairId}`);
  }
}

export async function removeFriend(pairId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'friendships', pairId));
    await deleteDoc(doc(db, 'friendRequests', pairId)).catch(() => {});
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `friendships/${pairId}`);
  }
}

export function subscribeToIncomingFriendRequests(
  uid: string,
  cb: (items: FriendRequestDoc[]) => void,
): Unsubscribe {
  const q = query(
    collection(db, 'friendRequests'),
    where('toUid', '==', uid),
    limit(60),
  );
  return onSnapshot(
    q,
    (snap) => {
      const pending = snap.docs
        .map((d) => mapFriendRequestDoc(d.id, d.data()))
        .filter((r) => r.status === 'pending')
        .sort((a, b) => b.createdAt - a.createdAt);
      cb(pending);
    },
    (err) => {
      console.warn('Incoming friend requests error:', err.message);
    },
  );
}

export function subscribeToOutgoingFriendRequests(
  uid: string,
  cb: (items: FriendRequestDoc[]) => void,
): Unsubscribe {
  const q = query(
    collection(db, 'friendRequests'),
    where('fromUid', '==', uid),
    limit(60),
  );
  return onSnapshot(
    q,
    (snap) => {
      const pending = snap.docs
        .map((d) => mapFriendRequestDoc(d.id, d.data()))
        .filter((r) => r.status === 'pending')
        .sort((a, b) => b.createdAt - a.createdAt);
      cb(pending);
    },
    (err) => {
      console.warn('Outgoing friend requests error:', err.message);
    },
  );
}

export function subscribeToFriendships(
  uid: string,
  cb: (friends: FriendSummary[], raw: FriendshipDoc[]) => void,
): Unsubscribe {
  const q = query(
    collection(db, 'friendships'),
    where('users', 'array-contains', uid),
    limit(150),
  );
  return onSnapshot(
    q,
    (snap) => {
      const raw: FriendshipDoc[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          pairId: String(data.pairId ?? d.id),
          userA: String(data.userA ?? ''),
          userB: String(data.userB ?? ''),
          users: Array.isArray(data.users) ? data.users.map(String) : [],
          userAName: String(data.userAName ?? 'Kỳ thủ'),
          userAUsername: String(data.userAUsername ?? 'player'),
          userAPhotoURL: String(data.userAPhotoURL ?? ''),
          userACountry: normalizeCountryCode(typeof data.userACountry === 'string' ? data.userACountry : 'VN'),
          userBName: String(data.userBName ?? 'Kỳ thủ'),
          userBUsername: String(data.userBUsername ?? 'player'),
          userBPhotoURL: String(data.userBPhotoURL ?? ''),
          userBCountry: normalizeCountryCode(typeof data.userBCountry === 'string' ? data.userBCountry : 'VN'),
          createdAt: toMillis(data.createdAt),
        };
      });
      const summaries = snap.docs
        .map((d) => mapFriendshipToSummary(d.data(), d.id, uid))
        .sort((a, b) => a.displayName.localeCompare(b.displayName, 'vi'));
      cb(summaries, raw);
    },
    (err) => {
      console.warn('Friendships snapshot error:', err.message);
    },
  );
}

// ---------------------------------------------------------------------------
// Friends-Only Direct Chats (Messenger)
// ---------------------------------------------------------------------------

export function subscribeToDirectChats(
  uid: string,
  cb: (threads: DirectChatThread[]) => void,
): Unsubscribe {
  const q = query(
    collection(db, 'directChats'),
    where('users', 'array-contains', uid),
    limit(100),
  );
  return onSnapshot(
    q,
    (snap) => {
      const threads = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            pairId: String(data.pairId ?? d.id),
            userA: String(data.userA ?? ''),
            userB: String(data.userB ?? ''),
            users: Array.isArray(data.users) ? data.users.map(String) : [],
            lastMessageText: String(data.lastMessageText ?? ''),
            lastMessageSenderId: String(data.lastMessageSenderId ?? ''),
            lastMessageAt: toMillis(data.lastMessageAt),
            lastReadA: Number(data.lastReadA ?? 0),
            lastReadB: Number(data.lastReadB ?? 0),
          };
        })
        .sort((a, b) => b.lastMessageAt - a.lastMessageAt);
      cb(threads);
    },
    (err) => {
      console.warn('Direct chats snapshot error:', err.message);
    },
  );
}

export function subscribeToDirectMessages(
  pairId: string,
  cb: (messages: DirectChatMessage[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const q = query(
    collection(db, 'directChats', pairId, 'messages'),
    orderBy('createdAt', 'asc'),
    limit(150),
  );
  return onSnapshot(
    q,
    (snap) => {
      cb(
        snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            senderId: String(data.senderId ?? ''),
            text: String(data.text ?? ''),
            createdAt: toMillis(data.createdAt),
          };
        }),
      );
    },
    (err) => {
      console.warn('Direct messages snapshot error:', err.message);
      onError?.(err);
    },
  );
}

export async function sendDirectMessage(params: {
  myUid: string;
  friendUid: string;
  text: string;
}): Promise<void> {
  const cleanText = params.text.trim().slice(0, 1000);
  if (!cleanText) return;
  const pairId = makeFriendPairId(params.myUid, params.friendUid);
  const [userA, userB] = sortPairUids(params.myUid, params.friendUid);
  const isMeA = params.myUid === userA;
  const chatRef = doc(db, 'directChats', pairId);
  const msgCol = collection(db, 'directChats', pairId, 'messages');

  try {
    const now = Date.now();
    const chatSnap = await getDoc(chatRef);
    const preview = cleanText.slice(0, 200);
    if (!chatSnap.exists()) {
      await setDoc(chatRef, {
        pairId,
        userA,
        userB,
        users: [userA, userB],
        lastMessageText: preview,
        lastMessageSenderId: params.myUid,
        lastMessageAt: serverTimestamp(),
        lastReadA: isMeA ? now : 0,
        lastReadB: isMeA ? 0 : now,
      });
    } else {
      await updateDoc(chatRef, {
        lastMessageText: preview,
        lastMessageSenderId: params.myUid,
        lastMessageAt: serverTimestamp(),
        ...(isMeA ? { lastReadA: now } : { lastReadB: now }),
      });
    }
    await addDoc(msgCol, {
      senderId: params.myUid,
      text: cleanText,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `directChats/${pairId}`);
  }
}

export async function markDirectChatRead(pairId: string, myUid: string, userA: string): Promise<void> {
  try {
    const isMeA = myUid === userA;
    await updateDoc(doc(db, 'directChats', pairId), {
      ...(isMeA ? { lastReadA: Date.now() } : { lastReadB: Date.now() }),
    });
  } catch {
    // Thread might not exist yet or user unfriended
  }
}
