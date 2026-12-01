# Wellmax Brain Mobile

App iOS/Android cho hệ thống Wellmax Brain — **Capacitor 8 + React JS (JSX) + Vite 5 + Tailwind CSS 3**, dùng chung toàn bộ API `.NET 11` hiện có.

## 1. Cài đặt & chạy dev (web)

```powershell
cd D:\Code\WellmaxBrain\Mobile
npm install
npm run dev          # http://localhost:5180
```

Tạo `.env.local` trỏ tới API:

```ini
VITE_API_BASE=http://localhost:54723
```

Backend dev phải cho phép origin của app (đã cấu hình sẵn trong `appsettings.Development.json`):

```json
"Cors": { "AllowedOrigins": "http://localhost:5180,http://127.0.0.1:5180,https://localhost,capacitor://localhost" }
```

> Production: thêm origin thật của app (`https://localhost` với Android Capacitor, `capacitor://localhost` với iOS) vào `Cors__AllowedOrigins`.

## 2. Build & đóng gói native

```powershell
npm run build
npx cap sync
npx cap open android     # Android Studio → Run/Build APK
npx cap open ios         # Xcode (chỉ chạy trên macOS)
```

- Android: cần Android Studio + JDK 21; app id `vn.wellmax.brain`.
- iOS: cần macOS + Xcode; `npx cap add ios` nếu chưa có thư mục `ios/`.
- Sau khi đổi icon/splash: đặt file trong `android/app/src/main/res/` hoặc dùng `@capacitor/assets`.

## 3. Cấu hình backend cho mobile

### 3.1. Đăng nhập bằng token (không phụ thuộc cookie)

`POST /api/auth/mobile-login` → `{ user, token, expiresAt }`.

- App lưu `token` trong `localStorage` (WebView), gửi `Authorization: Bearer <token>` cho REST.
- SignalR: `/hubs/chat?access_token=<token>` (backend đã hỗ trợ đọc `access_token` cho path `/hubs`).
- Web ERP giữ nguyên cookie `wellmax_session`; không thay đổi luồng cũ.

### 3.2. Push notification (FCM)

Backend đọc cấu hình `Push:Firebase`:

```json
"Push": {
  "Firebase": {
    "Enabled": true,
    "ProjectId": "wellmax-brain",
    "ServiceAccountJson": "{...nội dung JSON service account...}",
    "ServiceAccountPath": "C:\\secrets\\firebase-service-account.json"
  }
}
```

- App đăng ký token qua `POST /api/push/register` (tự động sau khi đăng nhập, chỉ trên native).
- Kiểm tra: `GET /api/push/status`, `POST /api/push/test`.
- Chưa cấu hình → push tự bỏ qua (no-op), app vẫn nhận realtime khi mở.

**Cần bổ sung trong project native** (do `google-services.json` phụ thuộc Firebase project của bạn):
1. Tạo Firebase project + Android app `vn.wellmax.brain` / iOS bundle id tương ứng.
2. Tải `google-services.json` → `android/app/`; iOS: `GoogleService-Info.plist` + bật Push Notifications capability.
3. Android 13+: xin quyền `POST_NOTIFICATIONS` (plugin đã xử lý qua `requestPermissions`).

## 4. Cấu trúc

```
Mobile/
├── android/                  # project Android Studio (Capacitor sinh ra)
├── src/
│   ├── api/client.js         # fetch wrapper + Bearer token + endpoints
│   ├── auth/AuthContext.jsx  # đăng nhập/đăng xuất/phiên + đăng ký push
│   ├── components/           # Shell, BottomNav, UI kit, Toast
│   ├── native/device.js      # camera trước, GPS, rung (Capacitor/web)
│   ├── realtime/chatHub.js   # SignalR (/hubs/chat)
│   ├── screens/              # 16 màn hình
│   └── utils/                # format tiền/ngày, router hash
├── capacitor.config.json
└── vite.config.js
```

## 5. Màn hình đã có

| # | Màn hình | Trạng thái |
| :-: | :--- | :--- |
| 01 | Đăng nhập (+ quên mật khẩu OTP Zalo, nút sinh trắc học) | ✅ |
| 02 | Dashboard (công ty / cá nhân / không quyền) | ✅ dữ liệu thật |
| 03 | Danh sách đơn hàng (lọc trạng thái, tìm, tải thêm) | ✅ |
| 04 | Chi tiết đơn (đổi trạng thái, đẩy POS, xoá, tracking) | ✅ |
| 05 | Wizard tạo/sửa đơn 4 bước + FEFO | ✅ tạo & **sửa đơn** (4 bước, bảng giá, lô FEFO, Lưu/Đẩy POS) |
| 06 | Quá hạn vận chuyển (KPI lọc theo vùng, sync SPX, đổi trạng thái) | ✅ |
| 07 | Hóa đơn VAT (3 tab, ký số & phát hành, PDF) | ✅ |
| 08 | Kiểm kho (danh sách + **tạo phiếu, nhập thực tế, lưu nháp/hoàn tất**) | ✅ |
| 09 | Nhập kho (danh sách + **tạo phiếu, dòng hàng/lô/HSD, xác nhận nhập**) | ✅ |
| 10 | Chấm công 3 tầng: camera trước + bản đồ GPS + giờ + **hàng đợi offline** | ✅ ghi thật qua API mới |
| 11 | Lịch chấm công tháng + góp ý | ✅ |
| 12 | Bảng lương của tôi | ✅ |
| 13 | Chat — danh sách hội thoại (gộp đa kênh + nội bộ, 4 tab trạng thái) | ✅ |
| 14 | Chat — hội thoại (header teal, divider ngày, thẻ đơn AI dưới tin AI, gợi ý AI, @AI/@SP//stk, reaction/ghim/tìm kiếm, **trả lời quote Zalo**) | ✅ |
| 15 | Chat — thông tin hội thoại (màn riêng: hồ sơ, đơn nháp, ghi chú) | ✅ |
| 16 | Thêm / Hồ sơ / Cài đặt (Kiểm kho, Nhập kho, Hóa đơn, Lương, Lịch công, Quá hạn ship, **Tiến độ video**, **Chi phí**, **Quét đơn hàng**, Cài đặt, Đăng xuất) | ✅ |

## 6. Quyền thiết bị

- `Camera` (mặt trước) — chấm công.
- `Location` (GPS chính xác cao) — kiểm tra geofence.
- `Notifications` — push.
- Android: thêm vào `android/app/src/main/AndroidManifest.xml` nếu cần khai báo tường minh:

```xml
<uses-permission android:name="android.permission.CAMERA" />
<uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />
<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />
```

- iOS: `Info.plist` cần `NSCameraUsageDescription`, `NSLocationWhenInUseUsageDescription` (Capacitor tự thêm khi sync; kiểm tra lại trước khi gửi store).

## 7. Ghi chú kiểm thử

- Chưa chạy check-in thật trong lúc phát triển vì thao tác này **ghi dữ liệu chấm công** của nhân sự. Khi test, dùng tài khoản test và chấp nhận bản ghi `AttendanceRecords` ngày hôm đó (có thể xoá qua chức năng HR nếu được duyệt).
- Mở hội thoại chat sẽ đánh dấu đã đọc (`UnreadCount = 0`) — thao tác ghi nhỏ, nên test bằng tài khoản test.
