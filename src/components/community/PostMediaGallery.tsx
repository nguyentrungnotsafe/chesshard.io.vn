import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, ImageOff, X } from 'lucide-react';
import type { CommunityPostMediaDoc } from '../../types/chess';

interface PostMediaGalleryProps {
  media: CommunityPostMediaDoc[];
  loading?: boolean;
}

export const PostMediaGallery: React.FC<PostMediaGalleryProps> = ({ media, loading = false }) => {
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const [brokenIds, setBrokenIds] = useState<Set<string>>(() => new Set());
  const touchStartX = useRef<number | null>(null);

  const images = useMemo(() => {
    return media
      .filter(
        (item) =>
          item.kind === 'image' &&
          typeof item.dataUrl === 'string' &&
          /^data:image\/(webp|jpeg|png);base64,/.test(item.dataUrl),
      )
      .sort((a, b) => a.order - b.order);
  }, [media]);

  useEffect(() => {
    if (lightboxIdx === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxIdx(null);
      if (e.key === 'ArrowLeft') {
        setLightboxIdx((prev) => (prev === null ? null : (prev - 1 + images.length) % images.length));
      }
      if (e.key === 'ArrowRight') {
        setLightboxIdx((prev) => (prev === null ? null : (prev + 1) % images.length));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxIdx, images.length]);

  const markBroken = (id: string) => {
    setBrokenIds((prev) => {
      if (prev.has(id)) return prev;
      const next = new Set(prev);
      next.add(id);
      return next;
    });
  };

  if (loading) {
    return (
      <div className="h-48 sm:h-56 rounded-2xl bg-white/[0.04] animate-pulse border border-white/[0.06]" />
    );
  }

  if (images.length === 0) {
    return null;
  }

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null || images.length < 2) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
    const delta = endX - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(delta) < 42) return;
    if (delta < 0) {
      setLightboxIdx((prev) => (prev === null ? null : (prev + 1) % images.length));
    } else {
      setLightboxIdx((prev) => (prev === null ? null : (prev - 1 + images.length) % images.length));
    }
  };

  return (
    <div className="space-y-1.5">
      {images.length === 1 ? (
        <button
          type="button"
          onClick={() => setLightboxIdx(0)}
          className="block w-full rounded-2xl overflow-hidden bg-[#080C14] border border-white/[0.07] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4092FF]"
        >
          {brokenIds.has(images[0].id) ? (
            <div className="py-12 flex flex-col items-center justify-center gap-2 text-xs text-[#7D8798]">
              <ImageOff className="w-6 h-6 opacity-60" />
              Không thể hiển thị ảnh này
            </div>
          ) : (
            <img
              src={images[0].dataUrl}
              alt="Ảnh bài viết"
              loading="lazy"
              decoding="async"
              onError={() => markBroken(images[0].id)}
              className="block w-full h-auto max-h-[520px] object-contain mx-auto bg-[#080C14]"
            />
          )}
        </button>
      ) : (
        <div className="grid grid-cols-2 gap-1.5 rounded-2xl overflow-hidden">
          {images.slice(0, 4).map((img, idx) => {
            const isHeroThree = images.length === 3 && idx === 0;
            const remaining = images.length - 4;
            return (
              <button
                key={img.id}
                type="button"
                onClick={() => setLightboxIdx(idx)}
                className={`relative block w-full overflow-hidden bg-[#080C14] border border-white/[0.06] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4092FF] ${
                  isHeroThree ? 'col-span-2 aspect-[16/9]' : 'aspect-square'
                }`}
              >
                {brokenIds.has(img.id) ? (
                  <div className="w-full h-full flex items-center justify-center text-[#6E788A]">
                    <ImageOff className="w-5 h-5" />
                  </div>
                ) : (
                  <img
                    src={img.dataUrl}
                    alt={`Ảnh bài viết ${idx + 1}`}
                    loading="lazy"
                    decoding="async"
                    onError={() => markBroken(img.id)}
                    className="w-full h-full object-cover hover:scale-[1.02] transition-transform duration-200"
                  />
                )}
                {idx === 3 && remaining > 0 && (
                  <div className="absolute inset-0 bg-black/60 backdrop-blur-[1px] flex items-center justify-center">
                    <span className="text-2xl sm:text-3xl font-semibold text-white">+{remaining}</span>
                  </div>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Fullscreen Responsive Image Lightbox (touch swipe + keyboard) */}
      {lightboxIdx !== null && images[lightboxIdx] && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setLightboxIdx(null)}
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
          className="fixed inset-0 z-50 bg-black/94 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 select-none"
        >
          <button
            type="button"
            onClick={() => setLightboxIdx(null)}
            aria-label="Đóng ảnh"
            className="absolute top-3 right-3 sm:top-5 sm:right-5 w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer z-10"
          >
            <X className="w-5 h-5" />
          </button>

          {images.length > 1 && (
            <>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setLightboxIdx((lightboxIdx - 1 + images.length) % images.length);
                }}
                aria-label="Ảnh trước"
                className="hidden sm:flex absolute left-4 lg:left-6 w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 text-white items-center justify-center cursor-pointer z-10"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setLightboxIdx((lightboxIdx + 1) % images.length);
                }}
                aria-label="Ảnh tiếp theo"
                className="hidden sm:flex absolute right-4 lg:right-6 w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 text-white items-center justify-center cursor-pointer z-10"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </>
          )}

          <img
            src={images[lightboxIdx].dataUrl}
            alt={`Ảnh phóng to ${lightboxIdx + 1}`}
            onClick={(e) => e.stopPropagation()}
            className="max-w-full max-h-[82dvh] rounded-xl object-contain"
          />

          {images.length > 1 && (
            <div className="absolute bottom-5 left-1/2 -translate-x-1/2 px-3.5 py-1.5 rounded-full bg-black/60 border border-white/10 text-xs text-white/90 tabular-nums">
              {lightboxIdx + 1} / {images.length}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

