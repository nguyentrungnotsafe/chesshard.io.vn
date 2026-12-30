# Hướng dẫn build & cài đặt APK Android — ChessHard

Dự án Android của **ChessHard** đã được chuẩn bị sẵn trong thư mục `android/` (dùng chuẩn **Trusted Web Activity — TWA** chính chủ của Google/Android).

## Vì sao dùng chuẩn TWA?
- **Đăng nhập Google hoạt động 100%** (không bị lỗi chặn WebView như app bọc HTML thông thường).
- **Mọi tính năng giữ nguyên hoàn toàn**: Đấu trực tuyến, Cộng đồng, đăng nhiều ảnh, Nhắn tin mời chơi cờ, Stockfish 19, âm thanh cờ, xác thực email, đổi avatar.
- **Tự động cập nhật**: Mỗi khi bạn cập nhật web lên GitHub Pages, app APK cũng tự nhận bản mới mà không cần cài lại file APK.
- **Hỗ trợ cả tải ảnh từ thư viện máy** và chế độ ngoại tuyến (nhờ Service Worker đã tích hợp).

---

## Cách tải file `ChessHard.apk` nhanh nhất (không cần cài Android Studio)

1. Đồng bộ mã nguồn mới nhất lên **GitHub**.
2. Mở kho lưu trữ trên GitHub → chọn tab **Actions**.
3. Ở menu bên trái, bấm **Build Android APK** → bấm **Run workflow**.
   - Nếu bạn dùng tên miền riêng (vd: `https://chesshard.io.vn/`), hãy điền vào ô **URL web ChessHard**.
   - Nếu dùng GitHub Pages mặc định, giữ nguyên là được.
4. Chờ khoảng 2–3 phút cho chạy xong → bấm vào lượt chạy đó → kéo xuống mục **Artifacts** → tải **`ChessHard-Android-APK`**.
5. Giải nén ra file **`ChessHard.apk`**, chép vào điện thoại Android và mở để cài đặt (cho phép "Cài đặt ứng dụng không rõ nguồn gốc" nếu máy hỏi).

---

## Mẹo ẩn thanh địa chỉ Chrome (chạy toàn màn hình như app gốc)

Trong trang kết quả **Build Android APK** trên GitHub Actions, bạn sẽ thấy sẵn dòng **SHA-256 Fingerprint** và đoạn JSON mẫu.
Hãy lưu đoạn JSON đó vào file:
```
public/.well-known/assetlinks.json
```
rồi đồng bộ lại lên GitHub Pages. Sau khi GitHub Pages cập nhật, mở lại app **ChessHard** trên Android sẽ chạy toàn màn hình 100%.

---

## Tùy chọn: Ký bản phát hành Release / Google Play (`.aab`)

Nếu sau này bạn muốn đưa lên Google Play Store, hãy tạo file keystore `.jks` và thêm 4 **GitHub Repository Secrets**:
- `ANDROID_KEYSTORE_BASE64` (file `.jks` mã hóa base64)
- `ANDROID_KEYSTORE_PASSWORD`
- `ANDROID_KEY_ALIAS`
- `ANDROID_KEY_PASSWORD`

Workflow sẽ tự động tạo cả **`ChessHard.apk`** (cài trực tiếp) lẫn **`ChessHard.aab`** (đăng lên Google Play).

---

## Build thủ công trên Windows (Android Studio)

Bạn cũng có thể mở trực tiếp thư mục `android/` bằng **Android Studio** → chờ Gradle đồng bộ xong → chọn **Build → Build Bundle(s) / APK(s) → Build APK(s)**.
