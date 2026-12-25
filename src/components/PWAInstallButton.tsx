import React, { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC<{ className?: string; fullWidth?: boolean }> = ({
  className = '',
  fullWidth = false,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;

  const handleClick = async () => {
    if (isInstallable) {
      await install();
    } else {
      setShowGuide(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={`flex items-center justify-center gap-2 rounded-[6px] border border-white/10 hover:border-white/25 bg-transparent hover:bg-white/[0.03] text-[#929AA8] hover:text-[#F2F0EC] px-3 py-2 text-[12.5px] font-medium transition-colors whitespace-nowrap shrink-0 min-h-[40px] ${fullWidth ? 'w-full' : ''} ${className}`}
      >
        <Download className="w-3.5 h-3.5 text-[#4092FF] shrink-0" />
        <span>Cài đặt ứng dụng</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Hướng dẫn cài đặt ứng dụng ChessHard"
        >
          <div className="ch-card w-full max-w-md p-6 relative">
            <button
              type="button"
              onClick={() => setShowGuide(false)}
              aria-label="Đóng hướng dẫn"
              className="absolute right-4 top-4 p-2 rounded-lg text-[#94A3B8] hover:text-white hover:bg-[#1E293B]"
            >
              <X className="w-4 h-4" />
            </button>
            <h3 className="text-lg font-bold text-[#F8FAFC] mb-2">Cài đặt ChessHard</h3>
            {isIOS ? (
              <div className="text-sm text-[#94A3B8] space-y-2 leading-relaxed">
                <p>Trên iPhone / iPad (Safari):</p>
                <p className="flex items-center gap-2 text-[#F8FAFC]">
                  1. Nhấn nút <Share className="w-4 h-4 text-[#168BFF] inline" /> <strong>Chia sẻ</strong> trên thanh công cụ.
                </p>
                <p className="text-[#F8FAFC]">2. Chọn <strong>Thêm vào Màn hình chính</strong> (Add to Home Screen).</p>
              </div>
            ) : (
              <div className="text-sm text-[#94A3B8] space-y-2 leading-relaxed">
                <p>Trên trình duyệt máy tính hoặc Android (Chrome / Edge):</p>
                <p className="text-[#F8FAFC]">1. Mở biểu tượng cài đặt ứng dụng trên thanh địa chỉ trình duyệt.</p>
                <p className="text-[#F8FAFC]">2. Nhấn <strong>Cài đặt ChessHard</strong> để mở ở chế độ toàn màn hình và chơi cờ với máy cả khi ngoại tuyến.</p>
              </div>
            )}
            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-5 w-full ch-btn-primary rounded-xl py-2.5 text-sm font-semibold min-h-[44px]"
            >
              Đã hiểu
            </button>
          </div>
        </div>
      )}
    </>
  );
};
