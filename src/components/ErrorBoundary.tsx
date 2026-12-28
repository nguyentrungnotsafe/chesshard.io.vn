import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-[100dvh] bg-[#05070D] text-[#F8FAFC] flex items-center justify-center p-6">
          <div className="ch-card max-w-md w-full p-8 text-center space-y-4">
            <h1 className="text-xl font-bold">Đã xảy ra lỗi hiển thị</h1>
            <p className="text-sm text-[#94A3B8]">
              ChessHard gặp sự cố tạm thời. Vui lòng tải lại trang để tiếp tục.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="ch-btn-primary rounded-xl px-6 py-2.5 text-sm font-semibold min-h-[44px]"
            >
              Tải lại trang
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
