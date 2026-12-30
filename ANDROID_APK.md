# Hướng dẫn build & cài đặt APK Android toàn màn hình — ChessHard

← Quay lại **[README.md](./README.md)** · Web chính thức: [chesshard.io.vn](https://nguyentrungnotsafe.github.io/chesshard.io.vn/)

Dự án Android trong thư mục `android/` chạy **toàn màn hình 100% như ứng dụng gốc** (không còn thanh địa chỉ Chrome, không nút `×`, không thanh chia sẻ hay menu trình duyệt).

## Tính năng có sẵn trong bản APK toàn màn hình
- **Full màn hình ngay khi mở**, thanh trạng thái và thanh điều hướng đều đồng bộ màu tối `#05070D`.
- **Không cần cài lại APK khi cập nhật web**: ứng dụng luôn tự tải bản mới nhất của ChessHard.
- **Hỗ trợ chọn 1 ảnh (avatar) hoặc nhiều ảnh (Cộng đồng)** trực tiếp từ thư viện máy Android.
- **Nút Back vật lý/cử chỉ** quay lại trang trước thay vì thoát đột ngột.
- **Chơi ngoại tuyến cơ bản** và màn hình thông báo mất mạng kèm nút Thử lại.
- **Không bị tự zoom hay kéo làm tải lại trang** khi kéo quân cờ.

## Cách tải `ChessHard.apk`
1. Đồng bộ mã nguồn mới nhất lên **GitHub**.
2. Vào **Actions → Build Android APK** (lượt push thay đổi trong `android/` sẽ tự chạy, hoặc bấm **Run workflow**).
3. Chờ hoàn tất (~1–2 phút) → kéo xuống mục **Artifacts** → tải **`ChessHard-Android-APK`**.
4. Giải nén lấy **`ChessHard.apk`** và cài lên điện thoại Android (gỡ bản cũ trước nếu báo xung đột chữ ký).

## Lưu ý về đăng nhập trong APK toàn màn hình
- Do chính sách bảo mật của Google chặn cửa sổ popup Google Sign-In bên trong `WebView`, hãy **đăng nhập bằng Email & mật khẩu** của tài khoản ChessHard (bạn có thể cài mật khẩu cho tài khoản Google trước đó tại mục **Hồ sơ → Cài mật khẩu**).
- Đăng ký tài khoản mới, đổi mật khẩu, xác thực email, đấu trực tuyến, cộng đồng và nhắn tin đều hoạt động bình thường.

## Build release / Google Play (tùy chọn)
Thêm 4 GitHub Repository Secrets: `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD` để workflow tự xuất cả **`ChessHard.apk`** lẫn **`ChessHard.aab`**.
