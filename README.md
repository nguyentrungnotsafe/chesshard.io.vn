# ChessHard — Think Deeper. Play Harder.

Nền tảng cờ vua trực tuyến hiệu năng cao với phong cách đen – xanh điện (`#05070D` / `#0066FF`), hỗ trợ **Stockfish 19 WebAssembly**, chế độ thử thách **CHESSHARD EXTREME 4000+**, đồng bộ **Firebase**, phân tích hậu kỳ chuyên sâu và giải thích nước đi tiếng Việt (**ChessHard AI Coach**).

## Tính năng chính
- **Stockfish 19 thật** chạy trong Web Worker (`public/engine/stockfish-19-lite-single.js` + `.wasm`, dự phòng `stockfish-19-asm.js`).
- **16 cấp độ AI**, từ Cấp 1 (Mới bắt đầu) đến Cấp 16 **CHESSHARD EXTREME 4000+** (Stockfish mở khóa toàn sức không giới hạn Skill Level/UCI_Elo).
- **Chế độ chơi đa dạng**: Đấu với máy, Đấu trực tuyến theo phòng/ghép trận, Đấu 2 người tại máy.
- **Xác thực & Hồ sơ Firebase**: Đăng nhập Google, Đăng nhập/Đăng ký Email & mật khẩu, tách dữ liệu riêng tư (`users/{uid}`) và công khai (`publicProfiles/{uid}`).
- **Bảng xếp hạng Top 10 thời gian thực**: Tổng thể, Bullet, Blitz, Rapid (yêu cầu ≥ 5 ván xếp hạng; không dùng dữ liệu giả).
- **Phân tích hậu kỳ toàn diện**: Đánh giá từng nước đi, ACPL, độ chính xác ước tính, biểu đồ lợi thế Recharts tương tác, mũi tên nước tốt nhất/sai lầm và giải thích tiếng Việt qua **ChessHard AI Coach** (API server-side `/api/coach` với bộ quy tắc Stockfish dự phòng).
- **PWA cài đặt được**: Hỗ trợ cài đặt trên Android, iOS, Desktop và chơi ngoại tuyến với Stockfish.

## Cài đặt & chạy cục bộ

```bash
npm install
npm run dev
```

Mở `http://localhost:3000`.

### Kiểm thử & Build production

```bash
npm test
npm run lint
npm run build
npm start
```

## Cấu hình bên ngoài cần lưu ý

1. **Biến môi trường (`.env`)**
   - `GEMINI_API_KEY`: dùng ở phía server (`server.ts`, route `/api/coach`) cho giải thích nước đi tiếng Việt. Không bao giờ đưa khóa này xuống trình duyệt.
   - `APP_URL`: URL triển khai ứng dụng.

2. **Bật đăng nhập Email/Mật khẩu trên Firebase Console**
   - Đăng nhập Google đã hoạt động sẵn sau khi cấp phát Firebase.
   - Để dùng **Đăng nhập / Đăng ký bằng Email & mật khẩu**, vui lòng bật **Authentication → Sign-in method → Email/Password** trong Firebase Console của dự án.

3. **Triển khai Cloud Functions cho ELO & Bảng xếp hạng có thẩm quyền (Blaze plan)**
   - Quy tắc `firestore.rules` khóa ghi trực tiếp từ client lên `leaderboards/*`, `ratingHistory/*`, `achievements/*` và các trường ELO/thắng/hòa/thua trong `publicProfiles/*` nhằm chống gian lận.
   - Mã nguồn Cloud Functions đã được cung cấp sẵn tại `functions/index.js` (`finalizeRankedMatch`, `submitOnlineMove`, `resolveUsernameForLogin`).
   - Khi nâng cấp dự án Firebase lên gói Blaze, triển khai bằng:
     ```bash
     cd functions && npm install
     firebase deploy --only functions
     ```

4. **Bản quyền Stockfish 19 (GPL-3.0)**
   - Engine Stockfish 19 Lite WASM và ASM.js được đặt tại `public/engine/` kèm giấy phép đầy đủ tại `public/engine/STOCKFISH_LICENSE_GPL3.txt`.
   - Ứng dụng sử dụng bản `stockfish-19-lite-single` (~1.8 MB) để hoạt động mượt mà mà không cần COOP/COEP headers (giữ tương thích `signInWithPopup`). Nếu tự host với header `Cross-Origin-Opener-Policy`/`Cross-Origin-Embedder-Policy`, bạn có thể thay bằng bản đầy đủ đa luồng của Stockfish 19.
