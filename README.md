# ChessHard — Think Deeper. Play Harder.

Nền tảng cờ vua trực tuyến hiệu năng cao với giao diện tối – xanh điện (`#05070D` / `#0066FF`), tích hợp **Stockfish 19 WebAssembly**, thử thách **CHESSHARD EXTREME 4000+**, cộng đồng kỳ thủ, kết bạn – nhắn tin, phân tích ván đấu tiếng Việt (**HLV Trung**) và đầy đủ ứng dụng cho **Web, iOS (WebClip toàn màn hình), Android (APK toàn màn hình)** và **Windows 7 / 10 / 11 (.exe)**.

🌐 **Trang web chính thức:** [https://nguyentrungnotsafe.github.io/chesshard.io.vn/](https://nguyentrungnotsafe.github.io/chesshard.io.vn/)

---

## Tính năng chính

- **Stockfish 19 thật chạy trực tiếp trên thiết bị** (`public/engine/stockfish-19-lite-single.js` + `.wasm`, dự phòng `stockfish-19-asm.js`).
- **16 cấp độ AI**: từ Cấp 1 (Mới bắt đầu) đến Cấp 16 **CHESSHARD EXTREME 4000+** (mở khóa toàn sức Stockfish).
- **Chế độ chơi đa dạng**: Đấu với máy, Đấu trực tuyến theo phòng / ghép trận nhanh, Đấu 2 người tại máy.
- **Cộng đồng kỳ thủ**: 3 mục rõ ràng (`Đề xuất`, `Bài bạn bè`, `Bài của mình`), đăng bài kèm **nhiều ảnh**, thích, bình luận và chia sẻ mượt mà trên mọi thiết bị.
- **Kết bạn & Nhắn tin gọn gàng**: nút biểu tượng **Kết bạn & Nhắn tin** ở góc trái trên và biểu tượng **Thông báo** ở góc phải trên.
- **Tài khoản & Đồng bộ đám mây**: đăng nhập Google hoặc Email & mật khẩu, tự động đồng bộ lịch sử ván đấu, hồ sơ và cài đặt cá nhân trên mọi thiết bị.
- **Bảng xếp hạng trực tiếp**: Tổng thể, Bullet, Blitz, Rapid (tối thiểu 5 ván xếp hạng; chỉ hiển thị dữ liệu thật).
- **Phân tích hậu kỳ chuyên sâu**: đánh giá từng nước đi, ACPL, độ chính xác ước tính, biểu đồ lợi thế tương tác, mũi tên nước tốt nhất/sai lầm và giải thích tiếng Việt qua **HLV Trung** kèm giọng nam **Microsoft Azure AI Speech (`vi-VN-NamMinhNeural`)** (hỗ trợ dự phòng **Google Cloud TTS** trên máy chủ).
- **Tối ưu đa thiết bị**: giao diện thích ứng mượt cho **iPhone** (hỗ trợ tai thỏ/Dynamic Island, không tự phóng to ô nhập), **Android** và **Windows**, hỗ trợ cài đặt PWA.

---

## Tải & sử dụng trên mọi nền tảng

### 1. Web & PWA (iPhone, Android, Windows, macOS)
Mở trực tiếp [https://nguyentrungnotsafe.github.io/chesshard.io.vn/](https://nguyentrungnotsafe.github.io/chesshard.io.vn/) trên trình duyệt và chọn **Thêm vào màn hình chính** / **Cài đặt ứng dụng** nếu muốn dùng như app.

### 2. iOS (iPhone / iPad) — WebClip toàn màn hình 100%
- Mở bằng **Safari**: [`ChessHard.mobileconfig`](https://nguyentrungnotsafe.github.io/chesshard.io.vn/ios/ChessHard.mobileconfig) → **Cài đặt → Đã tải về hồ sơ → Cài đặt**.
- Chạy **toàn màn hình không thanh địa chỉ Safari**, biểu tượng `180×180` sắc nét, hỗ trợ tai thỏ / Dynamic Island, dễ gỡ bỏ bất cứ lúc nào.
- Xem hướng dẫn chi tiết tại **[IOS_WEBCLIP.md](./IOS_WEBCLIP.md)**.

### 3. Ứng dụng Android — `ChessHard.apk` (Toàn màn hình 100%)
- Chạy **toàn màn hình như app gốc** (không thanh địa chỉ Chrome), thanh trạng thái/điều hướng màu tối `#05070D`.
- Hỗ trợ chọn nhiều ảnh đăng bài, nút Back trong app, màn hình mất mạng và tự động cập nhật theo bản web.
- Tải qua GitHub: **Actions → Build Android APK → Artifacts → `ChessHard-Android-APK`**.
- Xem hướng dẫn chi tiết tại **[ANDROID_APK.md](./ANDROID_APK.md)**.

### 4. Ứng dụng Windows — `.exe` (Windows 7 SP1, 10, 11)
- Đóng gói độc lập trên nền **Electron 22.3.27** (không cần cài thêm WebView2 hay runtime phụ).
- Xuất ra 2 bản: **`ChessHard-Setup-...exe`** (bộ cài đặt có icon Desktop/Start Menu) và **`ChessHard-Portable-...exe`** (bấm đúp chạy ngay không cần cài).
- Hỗ trợ mặc định **`x64`** và tùy chọn **`ia32` / `both`** cho **Windows 7 32-bit**.
- Tải qua GitHub: **Actions → Build Windows EXE (Win 7/10/11) → Artifacts → `ChessHard-Windows-EXE`**.
- Xem hướng dẫn chi tiết tại **[WINDOWS_EXE.md](./WINDOWS_EXE.md)**.

> **Lưu ý đăng nhập trên WebClip iOS, APK Android & App Windows:** vui lòng dùng **Email & mật khẩu** nếu Google hạn chế cửa sổ đăng nhập Google trong ứng dụng toàn màn hình (tài khoản Google có thể cài mật khẩu một lần tại mục **Hồ sơ → Cài mật khẩu** trên trình duyệt).

---

## Cấu trúc dự án

```text
chesshard.io.vn/
├── src/                        # Mã nguồn web (React + TypeScript + Tailwind CSS)
├── public/engine/              # Stockfish 19 Lite WASM & ASM.js (+ giấy phép GPL-3.0)
├── public/ios/                 # Hồ sơ WebClip toàn màn hình iOS (ChessHard.mobileconfig)
├── android/                    # Dự án Android gốc toàn màn hình (build ra ChessHard.apk)
├── desktop/                    # Dự án Windows Electron 22 (build ra Setup & Portable .exe)
│   └── resources/              # Biểu tượng ChessHard (.ico đa kích thước & .png)
├── .github/workflows/
│   ├── deploy-pages.yml        # Tự động build & triển khai web lên GitHub Pages
│   ├── build-android-apk.yml   # Tự động build ChessHard.apk
│   └── build-windows-exe.yml   # Tự động build ChessHard Setup & Portable .exe
├── Dockerfile                  # Đóng gói máy chủ triển khai lên Google Cloud Run
├── GOOGLE_CLOUD_RUN.md         # Hướng dẫn kết nối Google Cloud Run & giọng nói HLV Trung
├── IOS_WEBCLIP.md              # Hướng dẫn chi tiết WebClip toàn màn hình iOS
├── ANDROID_APK.md              # Hướng dẫn chi tiết bản Android APK
├── WINDOWS_EXE.md              # Hướng dẫn chi tiết bản Windows EXE
└── README.md                   # Tổng quan dự án
```

---

## Chạy cục bộ & Phát triển

```bash
npm install
npm run dev
```

Mở trình duyệt tại `http://localhost:3000`.

### Kiểm thử & Build production

```bash
npm test
npm run lint
npm run build
npm start
```

### Biến môi trường (`.env`)
- `GEMINI_API_KEY`: khóa dùng ở phía server (`server.ts`, route `/api/coach`) cho tính năng giải thích nước đi tiếng Việt. Không bao giờ đưa khóa này xuống trình duyệt.
- `APP_URL`: địa chỉ triển khai ứng dụng.

---

## Giấy phép Stockfish 19 (GPL-3.0)

Engine Stockfish 19 Lite WASM và ASM.js được đặt tại `public/engine/` kèm toàn văn giấy phép tại `public/engine/STOCKFISH_LICENSE_GPL3.txt`. Bản `stockfish-19-lite-single` (~1.8 MB) giúp chạy mượt mà ngay trên trình duyệt, điện thoại và máy tính Windows mà không yêu cầu header đặc biệt.
