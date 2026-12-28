import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import type { CommunityPostMediaDoc } from '../../types/chess';
import { base64ChunksToBlobUrl, classifyVideoUrl } from '../../utils/communityMedia';

interface ChunkedVideoPlayerProps {
  videoId: string;
  mime: string;
  chunks: string[];
}

const ChunkedVideoPlayer: React.FC<ChunkedVideoPlayerProps> = ({ videoId, mime, chunks }) => {
  const [blobUrl, setBlobUrl] = useState<string>('');
  const [error, setError] = useState(false);

  useEffect(() => {
    let url = '';
    try {
      url = base64ChunksToBlobUrl(chunks, mime);
      setBlobUrl(url);
      setError(false);
    } catch {
      setError(true);
    }
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [videoId, mime, chunks]);

  if (error || !blobUrl) {
    return (
      <div className="rounded-xl bg-[#0B1120] border border-[#1E293B] p-4 text-xs text-[#94A3B8]">
        Không thể phát video này trên trình duyệt hiện tại.
      </div>
    );
  }

  return (
    <video
      src={blobUrl}
      controls
      playsInline
      preload="metadata"
      className="w-full max-h-[460px] rounded-xl bg-black border border-white/[0.08]"
    />
  );
};

interface PostMediaGalleryProps {
  media: CommunityPostMediaDoc[];
  loading?: boolean;
}

export const PostMediaGallery: React.FC<PostMediaGalleryProps> = ({ media, loading = false }) => {
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);

  const { images, chunkedVideos, urlVideos } = useMemo(() => {
    const imgs: CommunityPostMediaDoc[] = [];
    const videoGroups = new Map<string, { order: number; mime: string; parts: Array<{ idx: number; data: string }> }>();
    const urls: Array<{ id: string; url: string; provider: 'youtube' | 'direct'; embedUrl?: string }> = [];

    for (const item of media) {
      if (item.kind === 'image' && item.dataUrl && /^data:image\/(webp|jpeg);base64,/.test(item.dataUrl)) {
        imgs.push(item);
      } else if (item.kind === 'video_chunk' && item.videoId && item.data) {
        const g = videoGroups.get(item.videoId) ?? {
          order: item.order,
          mime: item.mime || 'video/mp4',
          parts: [],
        };
        g.parts.push({ idx: item.chunkIndex ?? 0, data: item.data });
        videoGroups.set(item.videoId, g);
      } else if (item.kind === 'video_url' && item.url) {
        const classified = classifyVideoUrl(item.url);
        if (classified) {
          urls.push({ id: item.id, ...classified });
        }
      }
    }

    const assembledVideos = Array.from(videoGroups.entries())
      .map(([videoId, g]) => ({
        videoId,
        order: g.order,
        mime: g.mime,
        chunks: g.parts.sort((a, b) => a.idx - b.idx).map((p) => p.data),
      }))
      .sort((a, b) => a.order - b.order);

    return { images: imgs, chunkedVideos: assembledVideos, urlVideos: urls };
  }, [media]);

  useEffect(() => {
    if (lightboxIdx === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxIdx(null);
      if (e.key === 'ArrowLeft') setLightboxIdx((prev) => (prev === null ? null : (prev - 1 + images.length) % images.length));
      if (e.key === 'ArrowRight') setLightboxIdx((prev) => (prev === null ? null : (prev + 1) % images.length));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxIdx, images.length]);

  if (loading) {
    return (
      <div className="h-44 rounded-xl bg-white/[0.04] animate-pulse border border-white/[0.06]" />
    );
  }

  if (images.length === 0 && chunkedVideos.length === 0 && urlVideos.length === 0) {
    return null;
  }

  return (
    <div className="space-y-2.5">
      {/* Multi-image responsive Facebook-style grid */}
      {images.length > 0 && (
        <div
          className={`grid gap-1.5 rounded-xl overflow-hidden ${
            images.length === 1
              ? 'grid-cols-1'
              : images.length === 2
              ? 'grid-cols-2'
              : images.length === 3
              ? 'grid-cols-2'
              : 'grid-cols-2'
          }`}
        >
          {images.slice(0, 4).map((img, idx) => {
            const isHeroThree = images.length === 3 && idx === 0;
            const remaining = images.length - 4;
            return (
              <button
                key={img.id}
                type="button"
                onClick={() => setLightboxIdx(idx)}
                className={`relative overflow-hidden bg-[#0A0E16] border border-white/[0.06] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4092FF] ${
                  isHeroThree ? 'col-span-2 aspect-[16/9]' : images.length === 1 ? 'max-h-[480px]' : 'aspect-square'
                }`}
              >
                <img
                  src={img.dataUrl}
                  alt={`Ảnh bài viết ${idx + 1}`}
                  loading="lazy"
                  className="w-full h-full object-cover hover:scale-[1.02] transition-transform duration-200"
                />
                {idx === 3 && remaining > 0 && (
                  <div className="absolute inset-0 bg-black/65 flex items-center justify-center">
                    <span className="text-2xl font-bold text-white">+{remaining}</span>
                  </div>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Chunked uploaded videos */}
      {chunkedVideos.map((vid) => (
        <ChunkedVideoPlayer
          key={vid.videoId}
          videoId={vid.videoId}
          mime={vid.mime}
          chunks={vid.chunks}
        />
      ))}

      {/* External HTTPS video links (YouTube nocookie embed or direct MP4) */}
      {urlVideos.map((v) =>
        v.provider === 'youtube' && v.embedUrl ? (
          <div
            key={v.id}
            className="relative w-full aspect-video rounded-xl overflow-hidden bg-black border border-white/[0.08]"
          >
            <iframe
              src={v.embedUrl}
              title="Video YouTube"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
              loading="lazy"
              referrerPolicy="strict-origin-when-cross-origin"
              className="absolute inset-0 w-full h-full border-0"
            />
          </div>
        ) : (
          <video
            key={v.id}
            src={v.url}
            controls
            playsInline
            preload="metadata"
            className="w-full max-h-[460px] rounded-xl bg-black border border-white/[0.08]"
          />
        ),
      )}

      {/* Fullscreen Image Lightbox */}
      {lightboxIdx !== null && images[lightboxIdx] && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setLightboxIdx(null)}
          className="fixed inset-0 z-50 bg-black/92 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <button
            type="button"
            onClick={() => setLightboxIdx(null)}
            aria-label="Đóng ảnh"
            className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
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
                className="absolute left-3 sm:left-6 w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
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
                className="absolute right-3 sm:right-6 w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </>
          )}

          <img
            src={images[lightboxIdx].dataUrl}
            alt={`Ảnh phóng to ${lightboxIdx + 1}`}
            onClick={(e) => e.stopPropagation()}
            className="max-w-full max-h-[86vh] rounded-lg object-contain"
          />

          {images.length > 1 && (
            <div className="absolute bottom-5 text-xs text-white/80 tabular-nums">
              {lightboxIdx + 1} / {images.length}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
