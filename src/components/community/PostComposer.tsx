import React, { useRef, useState } from 'react';
import { ImagePlus, Loader2, Send, Trash2, X } from 'lucide-react';
import type { PublicProfile } from '../../types/chess';
import { createCommunityPost } from '../../services/community';
import {
  compressPostImage,
  MAX_POST_IMAGES,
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

export const PostComposer: React.FC<PostComposerProps> = ({ profile, onCreated, showToast }) => {
  const imgInputRef = useRef<HTMLInputElement | null>(null);

  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [images, setImages] = useState<ImageDraft[]>([]);
  const [processingMedia, setProcessingMedia] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [statusLabel, setStatusLabel] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleImagesPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (files.length === 0) return;

    const availableSlots = MAX_POST_IMAGES - images.length;
    if (availableSlots <= 0) {
      setErrorMsg(`Đã chạm ngưỡng an toàn ${MAX_POST_IMAGES} ảnh trong một bài viết.`);
      return;
    }

    setErrorMsg(null);
    setProcessingMedia(true);
    try {
      const targetFiles = files.slice(0, availableSlots);
      const added: ImageDraft[] = [];
      const failedNames: string[] = [];
      for (let i = 0; i < targetFiles.length; i += 1) {
        if (targetFiles.length > 1) {
          setStatusLabel(`Đang tối ưu ảnh ${i + 1}/${targetFiles.length}...`);
        }
        try {
          const compressed = await compressPostImage(targetFiles[i]);
          added.push({
            id: `img_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 6)}`,
            ...compressed,
          });
        } catch (err) {
          if (targetFiles.length === 1) throw err;
          failedNames.push(targetFiles[i].name);
        }
      }
      if (added.length > 0) {
        setImages((prev) => [...prev, ...added]);
      }
      if (failedNames.length > 0) {
        setErrorMsg(`Đã bỏ qua ${failedNames.length} ảnh không hỗ trợ (hỗ trợ JPG, PNG, WebP).`);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể xử lý ảnh.');
    } finally {
      setProcessingMedia(false);
      setStatusLabel(null);
    }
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
        },
      });
      setTitle('');
      setBody('');
      setImages([]);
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
    <form
      onSubmit={handleSubmit}
      className="rounded-2xl bg-[#0D1320]/90 border border-white/[0.07] p-3.5 sm:p-5 space-y-3"
    >
      <input
        ref={imgInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        multiple
        onChange={handleImagesPick}
        className="hidden"
      />

      <div className="flex items-start gap-2.5 sm:gap-3">
        <div className="hidden sm:block shrink-0">
          <UserAvatar photoURL={profile.photoURL} name={profile.displayName} size="md" />
        </div>
        <div className="flex-1 min-w-0 space-y-2">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={140}
            placeholder="Tiêu đề bài viết..."
            className="w-full rounded-xl bg-[#080D17] border border-white/[0.08] focus:border-[#4092FF]/70 focus:outline-none px-3.5 sm:px-4 py-2.5 text-[15px] sm:text-sm font-medium text-[#F4F2EE] placeholder:text-[#64748B] transition-colors"
          />
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            rows={2}
            maxLength={2000}
            placeholder="Chia sẻ ván cờ hay, khai cuộc yêu thích hoặc cảm nghĩ của bạn..."
            className="w-full rounded-xl bg-[#080D17] border border-white/[0.08] focus:border-[#4092FF]/70 focus:outline-none px-3.5 sm:px-4 py-2.5 text-[15px] sm:text-sm text-[#E5E7EB] placeholder:text-[#64748B] resize-y min-h-[68px] transition-colors"
          />
        </div>
      </div>

      {/* Scrollable multi-image preview grid */}
      {images.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center justify-between text-[11.5px] text-[#8B95A6]">
            <span>Đã chọn {images.length} ảnh</span>
            {images.length > 1 && (
              <button
                type="button"
                onClick={() => setImages([])}
                className="inline-flex items-center gap-1 text-[#94A3B8] hover:text-rose-400 cursor-pointer py-0.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Xóa tất cả
              </button>
            )}
          </div>
          <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-2 max-h-60 overflow-y-auto pr-1 ch-scroll">
            {images.map((img) => (
              <div
                key={img.id}
                className="relative aspect-square rounded-xl overflow-hidden border border-white/[0.08] bg-[#080D17]"
              >
                <img src={img.dataUrl} alt="Ảnh đính kèm" className="w-full h-full object-cover" />
                <button
                  type="button"
                  onClick={() => setImages((prev) => prev.filter((x) => x.id !== img.id))}
                  aria-label="Xóa ảnh"
                  className="absolute top-1.5 right-1.5 w-7 h-7 sm:w-6 sm:h-6 rounded-full bg-black/75 hover:bg-red-600 text-white flex items-center justify-center cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {errorMsg && (
        <p className="text-xs text-[#FCA5A5] bg-red-500/10 border border-red-500/25 rounded-xl px-3 py-2 leading-relaxed">
          {errorMsg}
        </p>
      )}

      <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/[0.06]">
        <button
          type="button"
          disabled={processingMedia || publishing}
          onClick={() => imgInputRef.current?.click()}
          className="inline-flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-xs sm:text-[13px] font-medium text-[#D6DCE6] hover:bg-white/[0.06] hover:text-white cursor-pointer disabled:opacity-40 min-h-[42px] transition-colors"
        >
          <ImagePlus className="w-4 h-4 text-[#34D399]" />
          <span>{images.length > 0 ? `Thêm ảnh (${images.length})` : 'Thêm ảnh'}</span>
        </button>

        <button
          type="submit"
          disabled={publishing || processingMedia || !title.trim()}
          className="ch-btn-primary rounded-xl px-5 py-2.5 text-xs sm:text-[13px] font-semibold inline-flex items-center justify-center gap-2 min-h-[42px] cursor-pointer disabled:opacity-45 shrink-0"
        >
          {publishing || processingMedia ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Send className="w-3.5 h-3.5" />
          )}
          <span>{statusLabel ?? (processingMedia ? 'Đang xử lý...' : publishing ? 'Đang đăng...' : 'Đăng bài')}</span>
        </button>
      </div>
    </form>
  );
};


