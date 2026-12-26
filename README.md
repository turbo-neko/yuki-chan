# Gemini-chan Pixel

Giao diện mùa đông pixel **`640×360`** (nguyên **`3×`** trên `1080p`) cho **Antigravity**, tích hợp sẵn **kính mờ sidebar/chat**, **tuyết rơi quanh năm** và **trò chơi nặn người tuyết tương tác** ngay trên mép thanh nhập chat.

## Xem trước

### Noel Cottage + Frosted Glass Sidebar + Snowman
![Gemini-chan Pixel Live UI](screenshots/preview-winter.png)

### Nặn người tuyết & cầu tuyết hữu cơ
![Interactive Snowman Preview](screenshots/preview-snowman.png)

### Hiệu ứng rơi tan rã tự nhiên
![Snowman Crumble Preview](screenshots/preview-shatter.png)

### Winter Aurora Preset (Dark)
![Winter Aurora Static Backdrop](screenshots/preview-aurora.png)

### Winter & Noel Presets (Light)
![Winter Light Static Backdrop](screenshots/preview-winter-light.png)
![Noel Light Static Backdrop](screenshots/preview-noel-light.png)
![Winter Home Light Static Backdrop](screenshots/preview-home-light.png)

---

## Tính năng chính
- **12 preset theme gốc (`themes/` + `assets/`):** `Gemini Noel`, `Gemini Winter` × (`Mặc định`, `Quiet`, `Static`) × (`Dark`, `Light`).
- **Kính mờ & tuyết rơi quanh năm (`glass/glass.mjs`):**
  - Sidebar kính mờ cache GPU tĩnh (không blur lại mỗi khung), khung chat & bong bóng người dùng kính mờ.
  - Tuyết rơi 2 lớp (`96` bông, không hết hạn sau 1/1), tự tạm dừng khi ẩn cửa sổ.
  - Sao băng nhẹ (Dark) & cực quang thở dịu (Winter Dark).
- **Trò chơi người tuyết (`glass/snowman.js`):**
  - Giữ & kéo trên dải tuyết trắng để lăn cầu tuyết (khoét tuyết thật, tuyết rơi tự bồi lại).
  - Thả bóng giữ nguyên trên tuyết; nhấc đặt bóng nhỏ lên bóng lớn để ghép người tuyết (nón len, khăn 2 đuôi tua rua, mắt chớp, mũi cà rốt, tay cành cây, nút gỗ, màu pastel ngẫu nhiên).
  - **Nhấp** vào người tuyết để đổi màu mượt (đứng im tại chỗ); **rê chuột** để vẫy tay.
  - Thả trên cao trong bề ngang thanh nhập → tự rơi lún thật & đẩy tuyết dạt 2 bên; kéo ra ngoài sàn → tan rã chậm thành cục tuyết tròn, cành tay, nút gỗ, cà rốt, nón & khăn chao liệng.
  - Tự lưu trạng thái trong `localStorage` (`gg_snowman_state_v1`).

## Cài đặt nhanh (Windows)
1. **Phần Theme Pixel:** Sao chép thư mục repo (hoặc đặt tên `gemini-pixel-noel`) vào:
   ```text
   %USERPROFILE%\.gemini\config\plugins\gemini-pixel-noel
   ```
   Sau đó bật/tắt trực tiếp thẻ **Gemini-chan Pixel** trong **Plugins** và chọn preset ở **Settings → Appearance**.
2. **Phần Kính mờ, Tuyết rơi & Người tuyết (`glass/` — tuỳ chọn):**
   - `glass\Launch-Antigravity-Glass.cmd` — mở Antigravity kèm hiệu ứng (chạy ẩn, không mở cửa sổ console).
   - `glass\Apply-Now.cmd` — nạp lại ngay khi Antigravity đã mở sẵn cổng CDP (hoặc sau khi sửa `glass\config.json`).
   - `glass\Restart-With-Glass.cmd` — đóng Antigravity (kể cả khay hệ thống) rồi mở lại kèm hiệu ứng.
   - `glass\Remove-Glass.cmd` — gỡ sạch toàn bộ hiệu ứng & khôi phục tuyết mặc định.

## Tuỳ chỉnh nhanh (`glass/config.json`)
| Khoá | Mặc định | Ý nghĩa |
| --- | --- | --- |
| `snowCount` | `96` | Số bông tuyết rơi (`0–180`) |
| `snowToy` | `true` | Bật/tắt dải tuyết & người tuyết tương tác |
| `ambientCanvas` | `true` | Bật/tắt lớp tuyết rơi, sao băng, cực quang |
| `glassComposer` | `true` | Kính mờ khung nhập chat |
| `glassUserBubble` | `true` | Kính mờ bong bóng tin nhắn người dùng |
| `targetFps` | `30` | Giới hạn FPS lớp nền (`10–60`) |

> **Lưu ý về hiệu ứng mùa mới của Google:** Khi có hiệu ứng mùa xuân sau ngày 1/1, chỉ cần đặt `"snowToy": false` và `"ambientCanvas": false` trong `glass/config.json` rồi chạy `glass\Apply-Now.cmd` để giữ nguyên kính mờ sidebar và nhường chỗ cho hiệu ứng mới.

## Giấy phép & Ghi công
Dự án này sử dụng tài nguyên nghệ thuật phái sinh từ các kho nguồn mở (xem đầy đủ tại [CREDITS.md](CREDITS.md)) và được phân phối phi thương mại theo giấy phép **[CC BY-NC-SA 4.0](LICENSE)**:
- Được phép chia sẻ và chỉnh sửa cho mục đích **phi thương mại**.
- Bắt buộc **ghi công tác giả gốc** (đặc biệt thiết kế nhân vật Gemini-chan của **ZipZipPipe**, sprite từ `yiqiangchen2026/pixel-ai-chan` & `lmy414/ai-chan-sheets`, cấu trúc theme từ `blycr/antigravity-theme-gemini-chan`).
- Mọi bản phái sinh phải phân phối lại theo cùng giấy phép **CC BY-NC-SA 4.0**.
- Toàn bộ mã JavaScript bổ sung trong `glass/` (`glass.mjs`, `snowman.js`) cũng được chia sẻ cùng kho lưu trữ này theo tinh thần mở phi thương mại (CC BY-NC-SA 4.0).
