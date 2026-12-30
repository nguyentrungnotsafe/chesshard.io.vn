# Hướng dẫn triển khai máy chủ ChessHard lên Google Cloud Run

← Quay lại **[README.md](./README.md)** · Web chính thức: [chesshard.io.vn](https://nguyentrungnotsafe.github.io/chesshard.io.vn/)

Triển khai máy chủ (`Dockerfile`) lên **Google Cloud Run** giúp **web GitHub Pages, WebClip iOS, APK Android và Windows EXE** cùng dùng được:
- **Giọng nam tiếng Việt Microsoft Azure AI Speech (`vi-VN-NamMinhNeural`)** miễn phí qua `msedge-tts`.
- *(Tùy chọn)* **Google Cloud Text-to-Speech (`vi-VN-Wavenet-B`)** tự động dự phòng khi cần.
- *(Tùy chọn)* **API phân tích & trò chuyện HLV Trung** (`/api/coach`, `/api/coach/trung/chat`).

## Bước 1 — Triển khai lên Google Cloud Run (2 phút)
1. Mở [Google Cloud Console](https://console.cloud.google.com/) → chọn dự án của bạn → bấm biểu tượng **Cloud Shell** (`>_`) ở góc phải trên.
2. Tải mã nguồn về và triển khai trực tiếp:

```bash
git clone https://github.com/nguyentrungnotsafe/chesshard.io.vn.git
cd chesshard.io.vn
gcloud run deploy chesshard-api \
  --source . \
  --region asia-southeast1 \
  --allow-unauthenticated \
  --port 8080
```

3. Sau khi hoàn tất, sao chép **Service URL** mà Cloud Run in ra (dạng `https://chesshard-api-xxxxx-as.a.run.app`).
   - Kiểm tra nhanh bằng trình duyệt: mở `<Service URL>/api/health` → thấy `"ok":true` là thành công!

## Bước 2 — Kết nối với Web GitHub Pages, WebClip iOS, APK Android & Windows EXE
1. Vào GitHub repo **`nguyentrungnotsafe/chesshard.io.vn`** → **Settings → Secrets and variables → Actions → tab Variables**.
2. Bấm **New repository variable**:
   - **Name:** `VITE_API_BASE_URL`
   - **Value:** `<Service URL>` (ví dụ `https://chesshard-api-xxxxx-as.a.run.app`, **không** có dấu `/` ở cuối)
3. Vào **Actions → Deploy to GitHub Pages → Run workflow** để build lại web.
   - Sau khi triển khai xong (~1 phút), **cả Web, WebClip iOS, APK Android lẫn Windows EXE đều tự động gọi về Cloud Run và phát giọng nói HLV Trung!**

## Biến môi trường tùy chọn trên Cloud Run
Bạn có thể thêm trực tiếp trong **Cloud Run → chesshard-api → Edit & Deploy New Revision → Variables & Secrets** (tuyệt đối không đưa API key xuống trình duyệt):

| Biến | Công dụng |
|---|---|
| `GEMINI_API_KEY` | Bật trò chuyện & giải thích nâng cao cho HLV Trung |
| `AZURE_SPEECH_KEY` & `AZURE_SPEECH_REGION` | Dùng Microsoft Azure AI Speech REST chính thức (mặc định đang dùng mã nguồn mở miễn phí `msedge-tts`) |
| `GOOGLE_TTS_API_KEY` | Bật **Google Cloud Text-to-Speech** (`vi-VN-Wavenet-B`) làm nguồn giọng dự phòng tự động |
| `ALLOWED_ORIGINS` | Thêm tên miền khác được phép gọi API (phân cách bằng dấu phẩy; mặc định đã mở cho `nguyentrungnotsafe.github.io` và `chesshard.io.vn`) |
