# Suno Downloader Studio V1

Ứng dụng web hỗ trợ kiểm tra liên kết Suno, xác minh quyền truy cập CORS trên trình duyệt, giải mã âm thanh bằng Web Audio API, chuyển đổi WAV 16-bit, chuẩn hóa ảnh bìa JPEG, xuất lời bài hát UTF-8 TXT và đóng gói lưu trữ `.ZIP` ngay trên thiết bị người dùng.

---

## 1. Mục tiêu & Nguyên tắc kỹ thuật

- **Trung thực nguồn dữ liệu:** Không giả lập dữ liệu thành công khi nguồn bị chặn CORS hoặc không tồn tại. Không yêu cầu mật khẩu, cookie hay token Suno và không dùng proxy vượt cơ chế bảo vệ.
- **Minh bạch định dạng:** Phân biệt rõ **MP3/âm thanh nguồn**, **WAV chuyển đổi trên trình duyệt** (16-bit PCM từ nguồn, không phải bản master gốc), **Âm thanh gốc**, **Video MP4**, **Ảnh bìa JPEG** và **Lời bài hát TXT**.
- **Xử lý hoàn toàn trên thiết bị:** Giải mã âm thanh (Web Audio API), vẽ ảnh bìa JPEG (HTML5 Canvas) và nén ZIP (`JSZip`) chạy trực tiếp tại trình duyệt, bảo vệ dữ liệu cá nhân.

## 2. Cấu trúc thư mục

```text
├── index.html                        # Trang gốc, cấu hình tiếng Việt & Be Vietnam Pro
├── metadata.json                     # Thông tin ứng dụng
├── package.json                      # Thư viện & scripts (tsx/node server.ts)
├── server.ts                         # Express server giải mã redirect liên kết /s & phục vụ SPA
├── src/
│   ├── App.tsx                       # Khung ứng dụng chính & quản lý lịch sử localStorage
│   ├── index.css                     # Tailwind CSS v4 & quy chuẩn font Be Vietnam Pro
│   ├── core/                         # Logic nghiệp vụ thuần (không phụ thuộc DOM)
│   │   ├── sunoUrl.ts                # Nhận diện & kiểm tra hợp lệ URL Suno (/song, /s, /hook, CDN)
│   │   ├── sunoClipParser.ts         # Phân tích JSON bài hát công khai từ studio-api.prod.suno.com
│   │   ├── wavEncoder.ts             # Bộ mã hóa RIFF/WAVE PCM 16-bit & chuẩn hóa tên tệp
│   │   ├── formatters.ts             # Định dạng ngày giờ Việt Nam (DD/MM/YYYY HH:mm), dung lượng, TXT
│   │   ├── historyStore.ts           # Quản lý, tìm kiếm, lọc và sao lưu JSON lịch sử thiết bị
│   │   └── sunoCore.test.ts          # Bộ kiểm thử đơn vị (node:test)
│   ├── engines/                      # Bộ xử lý trình duyệt (Fetch CORS, Web Audio, JSZip)
│   │   ├── types.ts                  # Kiểu dữ liệu phiên bài hát & kết quả kiểm tra
│   │   ├── sunoProbe.ts              # Giải mã /s -> /song, đọc API công khai & luồng CDN
│   │   ├── mediaProcessor.ts         # Giải mã âm thanh, chuyển đổi WAV/JPEG & tạo mẫu Web Audio
│   │   └── zipExporter.ts            # Đóng gói tệp .ZIP kèm manifest metadata.json
│   └── components/                   # Giao diện người dùng dạng module
│       ├── Header.tsx                # Thanh điều hướng 3 vùng chuẩn Responsive
│       ├── AnalyzerView.tsx          # Phòng phân tích liên kết & hướng dẫn tải chính thức
│       ├── LocalWorkbenchView.tsx    # Xử lý tệp cục bộ & kiểm thử Web Audio
│       ├── TrackStudioPanel.tsx      # Trình nghe thử, chỉnh sửa metadata & ma trận xuất 6 định dạng
│       ├── AudioPreviewPlayer.tsx    # Trình phát âm thanh & biểu đồ sóng âm
│       ├── HistoryView.tsx           # Quản lý lịch sử, tìm kiếm, lọc & xuất/nhập JSON
│       └── GuideLegalView.tsx        # Tài liệu kỹ thuật & cam kết bản quyền
```

## 3. Công nghệ sử dụng

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Lucide Icons
- **Backend tối giản:** Node.js + Express (`server.ts`) chỉ thực hiện giải mã HTTP redirect cho liên kết rút gọn `/s/` và `/hook/` của `suno.com` (không nhận URL tùy ý, không proxy media)
- **Media & Storage:** Web Audio API, HTML5 Canvas, File/Blob API, JSZip, `localStorage`
- **Font chữ:** Be Vietnam Pro (`line-height: 1.6`, hỗ trợ đầy đủ dấu tiếng Việt)

## 4. Yêu cầu môi trường & Cài đặt

- Node.js >= 22 (hỗ trợ chạy trực tiếp `node server.ts` cho môi trường production)
- npm >= 10

```bash
# 1. Cài đặt thư viện
npm install

# 2. Chạy kiểm thử đơn vị logic cốt lõi
npx --yes tsx --test src/core/sunoCore.test.ts

# 3. Khởi chạy môi trường phát triển (port 3000)
npm run dev

# 4. Kiểm tra TypeScript, đóng gói và chạy production
npm run lint
npm run build
NODE_ENV=production npm start
```

## 5. Bảng trạng thái chức năng (V1.0)

| Chức năng | Trạng thái | Ghi chú kỹ thuật |
| :--- | :--- | :--- |
| Nhập & kiểm tra hợp lệ URL Suno (`/song`, `/s`, `/hook`, CDN) | Hoàn thành | Kiểm tra cú pháp, giao thức, tên miền, tách mã bài hát |
| Tự động giải mã liên kết rút gọn `/s/` và `/hook/` | Hoàn thành | Qua `/api/suno/resolve-share` cố định tới `suno.com`, không proxy media |
| Lấy metadata & tài nguyên công khai Suno | Hoàn thành | Gọi trực tiếp API công khai `studio-api.prod.suno.com/api/clip/<id>` và CDN |
| Nạp tệp cục bộ & tạo âm thanh kiểm thử Web Audio | Hoàn thành | Hỗ trợ MP3/WAV/OGG/M4A, ảnh bìa, lời TXT, video MP4 |
| Nghe thử âm thanh kèm sóng âm | Hoàn thành | Phát qua Object URL, tua thời gian, tắt/bật tiếng |
| Xuất MP3 / Âm thanh nguồn | Hoàn thành | Chỉ bật khi có tệp nguồn giải mã hợp lệ |
| Xuất WAV chuyển đổi trên trình duyệt | Hoàn thành | Giải mã Web Audio -> PCM 16-bit RIFF/WAVE |
| Xuất Âm thanh gốc & Video MP4 | Hoàn thành (có điều kiện) | Chỉ bật khi nguồn có tệp gốc hoặc luồng MP4 |
| Xuất Ảnh bìa JPEG & Lời bài hát TXT | Hoàn thành | Chuyển ảnh qua Canvas, xuất UTF-8 TXT chuẩn |
| Đóng gói tất cả thành `.ZIP` | Hoàn thành | JSZip trên thiết bị kèm tiến trình thực tế |
| Quản lý lịch sử thiết bị | Hoàn thành | Lưu `localStorage`, tìm kiếm, lọc, thử lại, sao lưu JSON |

## 6. Triển khai thực tế

Sau khi chạy `npm run build` để tạo thư mục `dist/`, khởi chạy máy chủ Node.js bằng lệnh `NODE_ENV=production npm start` (`node server.ts`) trên cổng `3000`. Máy chủ vừa phục vụ giao diện tĩnh `dist/` vừa cung cấp endpoint `/api/suno/resolve-share` để giải mã liên kết rút gọn `suno.com/s/...`.
