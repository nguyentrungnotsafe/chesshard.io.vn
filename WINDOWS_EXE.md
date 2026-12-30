# Hướng dẫn build & cài đặt ChessHard (.exe) cho Windows 7, 10, 11

← Quay lại **[README.md](./README.md)** · Web chính thức: [chesshard.io.vn](https://nguyentrungnotsafe.github.io/chesshard.io.vn/)

Thư mục `desktop/` (biểu tượng lưu tại `desktop/resources/`) đóng gói ChessHard thành ứng dụng máy tính Windows gốc bằng **Electron 22.3.27** — phiên bản hỗ trợ đầy đủ **Windows 7 SP1, Windows 10 và Windows 11** mà không cần cài thêm WebView2 hay runtime phụ nào.

## Hai file `.exe` được xuất ra
1. **`ChessHard-Setup-1.0.0-x64.exe`** — Bộ cài đặt tiêu chuẩn (tạo biểu tượng ngoài Desktop và trong Start Menu, có trình gỡ cài đặt sạch sẽ, không yêu cầu quyền Admin nếu không cần).
2. **`ChessHard-Portable-1.0.0-x64.exe`** — Bản chạy ngay không cần cài đặt (bấm đúp là chơi, tiện copy qua USB).

## Tính năng có sẵn
- **Giao diện ứng dụng riêng nền tối `#05070D`**, ẩn thanh menu trình duyệt, giữ nguyên biểu tượng ChessHard trên thanh Taskbar và Desktop.
- **Tự nhớ kích thước/vị trí cửa sổ** khi mở lại và chỉ cho phép 1 cửa sổ ChessHard chạy cùng lúc.
- **Phím tắt tiện lợi**: `F11` (toàn màn hình), `F5` / `Ctrl+R` (tải lại), `Alt+←/→` (quay lại/tiến tới), `Ctrl++/-/0` (phóng to/thu nhỏ).
- **Chọn nhiều ảnh đăng bài Cộng đồng** trực tiếp từ ổ cứng Windows.
- **Tự cập nhật theo bản web mới nhất** mà không cần cài lại `.exe`.
- **Màn hình mất mạng tiếng Việt** kèm nút Thử lại.

## Cách tải file `.exe`
1. Đồng bộ mã nguồn mới nhất lên **GitHub**.
2. Vào **Actions → Build Windows EXE (Win 7/10/11)** (lượt push thay đổi trong `desktop/` sẽ tự chạy, hoặc bấm **Run workflow**).
   - Nếu muốn build thêm cho **Windows 7 32-bit**, chọn **`arch: ia32`** hoặc **`both`** khi bấm **Run workflow**.
3. Chờ hoàn tất (~2–3 phút) → kéo xuống mục **Artifacts** → tải **`ChessHard-Windows-EXE`**.
4. Giải nén lấy file **`Setup`** hoặc **`Portable`** và mở lên chơi.

## Lưu ý nhỏ trên Windows
- **Windows SmartScreen**: do file chưa mua chứng chỉ ký số thương mại, lần mở đầu tiên Windows có thể hiện cảnh báo màu xanh → bấm **More info (Thông tin thêm) → Run anyway (Vẫn chạy)**.
- **Windows 7**: máy nên đã cài **Service Pack 1 (SP1)** và bật **TLS 1.2** để kết nối HTTPS ổn định.
- **Đăng nhập**: bạn nên đăng nhập bằng **Email & mật khẩu** nếu cửa sổ Google Sign-In bị Google hạn chế trong ứng dụng máy tính (có thể cài mật khẩu cho tài khoản Google tại mục **Hồ sơ → Cài mật khẩu** trên trình duyệt).
