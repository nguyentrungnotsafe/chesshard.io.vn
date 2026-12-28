import React, { useRef, useState } from 'react';
import { Film, ImagePlus, Link2, Loader2, Send, Trash2, X } from 'lucide-react';
import type { PublicProfile } from '../../types/chess';
import { createCommunityPost } from '../../services/community';
import {
  classifyVideoUrl,
  compressPostImage,
  formatFileSizeLabel,
  MAX_POST_IMAGES,
  MAX_POST_MEDIA_TOTAL,
  MAX_POST_VIDEO_BYTES,
  MAX_POST_VIDEOS,
  readAndChunkVideoFile,
  validateLargeVideoFile,
} from '../../utils/communityMedia';
import { UserAvatar } from './UserAvatar';

interface PostComposerProps {
  profile: PublicProfile;
  onCreated: (postId: string) => void;
  showToast: (msg: string, type?: 'info' | 'success' | 'error') => void;
}

interface ImageDraft {
  id: string;
  dataUrl: string;
  mime: 'image/webp' | 'image/jpeg';
  width: number;
  height: number;
}

interface VideoFileDraft {
  videoId: string;
  name: string;
  mime: 'video/mp4' | 'video/webm' | 'video/quicktime';
  chunks: string[];
  byteSize: number;
}

interface LargeVideoDraft {
  id: string;
  file: File;
  name: string;
  byteSize: number;
}

interface VideoUrlDraft {
  id: string;
  url: string;
  provider: 'youtube' | 'direct';
}

export const PostComposer: React.FC<PostComposerProps> = ({ profile, onCreated, showToast }) => {
  const imgInputRef = useRef<HTMLInputElement | null>(null);
  const vidInputRef = useRef<HTMLInputElement | null>(null);

  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [images, setImages] = useState<ImageDraft[]>([]);
  const [videoFiles, setVideoFiles] = useState<VideoFileDraft[]>([]);
  const [largeVideoFiles, setLargeVideoFiles] = useState<LargeVideoDraft[]>([]);
  const [videoUrls, setVideoUrls] = useState<VideoUrlDraft[]>([]);
  const [showLinkInput, setShowLinkInput] = useState(false);
  const [videoUrlInput, setVideoUrlInput] = useState('');
  const [processingMedia, setProcessingMedia] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [statusLabel, setStatusLabel] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const totalVideos = videoFiles.length + largeVideoFiles.length + videoUrls.length;
  const totalMedia = images.length + totalVideos;

  const handleImagesPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (files.length === 0) return;

    const availableSlots = Math.min(MAX_POST_IMAGES - images.length, MAX_POST_MEDIA_TOTAL - totalMedia);
    if (availableSlots <= 0) {
      setErrorMsg(`Đã chạm ngưỡng an toàn ${MAX_POST_IMAGES} ảnh trong một bài viết.`);
      return;
    }

    setErrorMsg(null);
    setProcessingMedia(true);
    try {
      const targetFiles = files.slice(0, availableSlots);
      const added: ImageDraft[] = [];
      for (let i = 0; i < targetFiles.length; i += 1) {
        if (targetFiles.length > 1) {
          setStatusLabel(`Đang tối ưu ảnh ${i + 1}/${targetFiles.length}...`);
        }
        const compressed = await compressPostImage(targetFiles[i]);
        added.push({
          id: `img_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 6)}`,
          ...compressed,
        });
      }
      setImages((prev) => [...prev, ...added]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể xử lý ảnh.');
    } finally {
      setProcessingMedia(false);
      setStatusLabel(null);
    }
  };

  const handleVideoPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (files.length === 0) return;

    const availableSlots = Math.min(MAX_POST_VIDEOS - totalVideos, MAX_POST_MEDIA_TOTAL - totalMedia);
    if (availableSlots <= 0) {
      setErrorMsg(`Tối đa ${MAX_POST_VIDEOS} video mỗi bài viết.`);
      return;
    }

    setErrorMsg(null);
    setProcessingMedia(true);
    try {
      const smallAdded: VideoFileDraft[] = [];
      const largeAdded: LargeVideoDraft[] = [];
      for (const file of files.slice(0, availableSlots)) {
        const check = validateLargeVideoFile(file);
        if (!check.ok) {
          throw new Error(check.error || 'Tệp video không hợp lệ.');
        }
        if (file.size <= MAX_POST_VIDEO_BYTES) {
          const chunked = await readAndChunkVideoFile(file);
          smallAdded.push({ ...chunked, name: file.name });
        } else {
          largeAdded.push({
            id: `lvid_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            file,
            name: file.name,
            byteSize: file.size,
          });
        }
      }
      if (smallAdded.length > 0) setVideoFiles((prev) => [...prev, ...smallAdded]);
      if (largeAdded.length > 0) setLargeVideoFiles((prev) => [...prev, ...largeAdded]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể đọc tệp video.');
    } finally {
      setProcessingMedia(false);
    }
  };

  const handleAddVideoUrl = () => {
    setErrorMsg(null);
    if (totalVideos >= MAX_POST_VIDEOS || totalMedia >= MAX_POST_MEDIA_TOTAL) {
      setErrorMsg(`Tối đa ${MAX_POST_VIDEOS} video mỗi bài viết.`);
      return;
    }
    const checked = classifyVideoUrl(videoUrlInput);
    if (!checked) {
      setErrorMsg('Liên kết video không hợp lệ. Vui lòng dán link https:// (YouTube hoặc file MP4).');
      return;
    }
    setVideoUrls((prev) => [
      ...prev,
      { id: `vu_${Date.now()}`, url: checked.url, provider: checked.provider },
    ]);
    setVideoUrlInput('');
    setShowLinkInput(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setErrorMsg('Vui lòng nhập tiêu đề bài viết.');
      return;
    }
    setPublishing(true);
    setStatusLabel('Đang chuẩn bị...');
    try {
      const postId = await createCommunityPost({
        author: profile,
        title: cleanTitle,
        body,
        onProgress: (label) => setStatusLabel(label),
        media: {
          images: images.map(({ dataUrl, mime, width, height }) => ({ dataUrl, mime, width, height })),
          videoFiles: videoFiles.map(({ videoId, mime, chunks }) => ({ videoId, mime, chunks })),
          largeVideoFiles: largeVideoFiles.map((lv) => lv.file),
          videoUrls: videoUrls.map(({ url, provider }) => ({ url, provider })),
        },
      });
      setTitle('');
      setBody('');
      setImages([]);
      setVideoFiles([]);
      setLargeVideoFiles([]);
      setVideoUrls([]);
      setShowLinkInput(false);
      showToast('Đã đăng bài lên Cộng đồng!', 'success');
      onCreated(postId);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể đăng bài lúc này.');
    } finally {
      setPublishing(false);
      setStatusLabel(null);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="rounded-2xl bg-[#0D1320]/90 border border-white/[0.07] p-4 sm:p-5 space-y-3.5">
      <input
        ref={imgInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        multiple
        onChange={handleImagesPick}
        className="hidden"
      />
      <input
        ref={vidInputRef}
        type="file"
        accept="video/mp4,video/webm,video/quicktime"
        multiple
        onChange={handleVideoPick}
        className="hidden"
      />

      <div className="flex items-start gap-3">
        <UserAvatar photoURL={profile.photoURL} name={profile.displayName} size="md" />
        <div className="flex-1 min-w-0 space-y-2.5">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={140}
            placeholder="Tiêu đề bài viết (ví dụ: Đòn thí Hậu cực gắt vừa đánh!)"
            className="w-full rounded-xl bg-[#080D17] border border-white/[0.08] focus:border-[#4092FF]/70 focus:outline-none px-4 py-2.5 text-sm font-medium text-[#F4F2EE] placeholder:text-[#64748B] transition-colors"
          />
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            rows={2}
            maxLength={2000}
            placeholder="Chia sẻ thêm cảm nghĩ, phân tích khai cuộc hoặc nước đi hay..."
            className="w-full rounded-xl bg-[#080D17] border border-white/[0.08] focus:border-[#4092FF]/70 focus:outline-none px-4 py-2.5 text-sm text-[#E5E7EB] placeholder:text-[#64748B] resize-y min-h-[64px] transition-colors"
          />
        </div>
      </div>

      {/* Selected Image Previews (unlimited scrollable grid) */}
      {images.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center justify-between text-[11px] text-[#8B95A6]">
            <span>Đã chọn {images.length} ảnh</span>
            {images.length > 1 && (
              <button
                type="button"
                onClick={() => setImages([])}
                className="inline-flex items-center gap-1 text-[#94A3B8] hover:text-rose-400 cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
                Xóa tất cả
              </button>
            )}
          </div>
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 max-h-56 overflow-y-auto pr-1 ch-scroll">
            {images.map((img) => (
              <div key={img.id} className="relative aspect-square rounded-lg overflow-hidden border border-white/[0.1] bg-[#0A0E16]">
                <img src={img.dataUrl} alt="Ảnh đính kèm" className="w-full h-full object-cover" />
                <button
                  type="button"
                  onClick={() => setImages((prev) => prev.filter((x) => x.id !== img.id))}
                  aria-label="Xóa ảnh"
                  className="absolute top-1 right-1 w-6 h-6 rounded-full bg-black/75 hover:bg-red-600 text-white flex items-center justify-center cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Selected Video Previews */}
      {(videoFiles.length > 0 || largeVideoFiles.length > 0 || videoUrls.length > 0) && (
        <div className="space-y-1.5">
          {videoFiles.map((vf) => (
            <div
              key={vf.videoId}
              className="flex items-center justify-between gap-2 rounded-lg bg-[#080D17] border border-white/[0.08] px-3 py-2 text-xs text-[#E2E8F0]"
            >
              <span className="flex items-center gap-2 min-w-0">
                <Film className="w-4 h-4 text-[#6BB0FF] shrink-0" />
                <span className="truncate">{vf.name}</span>
                <span className="text-[#64748B] shrink-0">({formatFileSizeLabel(vf.byteSize)})</span>
              </span>
              <button
                type="button"
                onClick={() => setVideoFiles((prev) => prev.filter((x) => x.videoId !== vf.videoId))}
                className="text-[#94A3B8] hover:text-red-400 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          ))}
          {largeVideoFiles.map((lv) => (
            <div
              key={lv.id}
              className="flex items-center justify-between gap-2 rounded-lg bg-[#080D17] border border-[#CBB47E]/25 px-3 py-2 text-xs text-[#E2E8F0]"
            >
              <span className="flex items-center gap-2 min-w-0">
                <Film className="w-4 h-4 text-[#E4D1A1] shrink-0" />
                <span className="truncate">{lv.name}</span>
                <span className="text-[#E4D1A1]/90 shrink-0">({formatFileSizeLabel(lv.byteSize)} · Storage)</span>
              </span>
              <button
                type="button"
                onClick={() => setLargeVideoFiles((prev) => prev.filter((x) => x.id !== lv.id))}
                className="text-[#94A3B8] hover:text-red-400 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          ))}
          {videoUrls.map((vu) => (
            <div
              key={vu.id}
              className="flex items-center justify-between gap-2 rounded-lg bg-[#080D17] border border-white/[0.08] px-3 py-2 text-xs text-[#E2E8F0]"
            >
              <span className="flex items-center gap-2 min-w-0">
                <Link2 className="w-4 h-4 text-[#34D399] shrink-0" />
                <span className="truncate">{vu.provider === 'youtube' ? 'YouTube: ' : ''}{vu.url}</span>
              </span>
              <button
                type="button"
                onClick={() => setVideoUrls((prev) => prev.filter((x) => x.id !== vu.id))}
                className="text-[#94A3B8] hover:text-red-400 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Video Link Input */}
      {showLinkInput && (
        <div className="flex flex-col sm:flex-row gap-2 pt-0.5">
          <input
            type="url"
            value={videoUrlInput}
            onChange={(e) => setVideoUrlInput(e.target.value)}
            placeholder="Dán link YouTube hoặc link MP4 (https://...)"
            className="flex-1 rounded-xl bg-[#070B14] border border-white/[0.09] focus:border-[#4092FF]/70 focus:outline-none px-3.5 py-2 text-xs text-[#F8FAFC] min-h-[40px]"
          />
          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleAddVideoUrl}
              className="ch-btn-primary rounded-xl px-4 py-2 text-xs font-semibold min-h-[40px] cursor-pointer"
            >
              Thêm link
            </button>
            <button
              type="button"
              onClick={() => {
                setShowLinkInput(false);
                setVideoUrlInput('');
              }}
              className="ch-btn-ghost rounded-xl px-3 py-2 text-xs min-h-[40px] cursor-pointer"
            >
              Hủy
            </button>
          </div>
        </div>
      )}

      {errorMsg && (
        <p className="text-xs text-[#FCA5A5] bg-red-500/10 border border-red-500/25 rounded-lg px-3 py-2 leading-relaxed">
          {errorMsg}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/[0.06]">
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            disabled={processingMedia || publishing}
            onClick={() => imgInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium text-[#CBD5E1] hover:bg-white/[0.06] hover:text-white cursor-pointer disabled:opacity-40"
          >
            <ImagePlus className="w-4 h-4 text-[#34D399]" />
            Ảnh{images.length > 0 ? ` (${images.length})` : ''}
          </button>
          <button
            type="button"
            disabled={processingMedia || publishing || totalVideos >= MAX_POST_VIDEOS}
            onClick={() => vidInputRef.current?.click()}
            title="Hỗ trợ chọn video tới 1 GB (video > 2 MB cần bật Firebase Storage)"
            className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium text-[#CBD5E1] hover:bg-white/[0.06] hover:text-white cursor-pointer disabled:opacity-40"
          >
            <Film className="w-4 h-4 text-[#6BB0FF]" />
            Video (≤1GB)
          </button>
          <button
            type="button"
            disabled={processingMedia || publishing || totalVideos >= MAX_POST_VIDEOS}
            onClick={() => setShowLinkInput((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium text-[#CBD5E1] hover:bg-white/[0.06] hover:text-white cursor-pointer disabled:opacity-40"
          >
            <Link2 className="w-4 h-4 text-[#CBB47E]" />
            Link video
          </button>
        </div>

        <button
          type="submit"
          disabled={publishing || processingMedia || !title.trim()}
          className="ch-btn-primary rounded-xl px-5 py-2 text-xs font-semibold inline-flex items-center gap-2 min-h-[40px] cursor-pointer disabled:opacity-45"
        >
          {publishing || processingMedia ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Send className="w-3.5 h-3.5" />
          )}
          {statusLabel ?? (processingMedia ? 'Đang xử lý...' : publishing ? 'Đang đăng...' : 'Đăng bài')}
        </button>
      </div>
    </form>
  );
};

