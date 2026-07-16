# AOV Ban Pick — Hệ thống Ban/Pick cho giải đấu Liên Quân Mobile

Web app 2 phần:
- **`/control`** — trang điều khiển cho bạn (operator): setup thông tin trận đấu, Last Pick,
  Draft, quản lý danh sách tướng, và khu vực Control (start/stop/next/previous...).
- **`/overlay`** — trang "sạch" (nền trong suốt) để dán vào OBS làm Browser Source, tự động
  đồng bộ theo những gì bạn chỉnh ở `/control` (poll mỗi ~1 giây qua database).

Hai trang đồng bộ với nhau qua 1 database Postgres (Neon) chứ không lưu trong trình duyệt,
nên bạn có thể mở `/control` trên máy điều khiển và `/overlay` trong OBS (máy khác cũng được,
miễn là cùng deploy Vercel) và chúng luôn khớp nhau.

## 1. Cài đặt database (Neon Postgres) — 1 lần duy nhất

1. Tạo tài khoản/project tại https://neon.tech (miễn phí).
2. Copy "Connection string" (bản **pooled connection**), dạng:
   `postgres://user:password@ep-xxxx-pooler.ap-southeast-1.aws.neon.tech/neondb?sslmode=require`
3. Tạo file `.env.local` ở thư mục gốc project (copy từ `.env.example`) và dán connection
   string vào biến `DATABASE_URL`.
4. Chạy lệnh khởi tạo bảng:
   ```bash
   npm install
   npm run db:init
   ```
   Lệnh này tạo 2 bảng: `match_state` (trạng thái trận đấu hiện tại) và `champions`
   (danh sách tướng + link ảnh).

## 2. Chạy thử ở máy local

```bash
npm install
npm run dev
```
Mở `http://localhost:3000/control` để chỉnh, mở `http://localhost:3000/overlay` (cửa sổ khác)
để xem kết quả — 2 tab sẽ tự đồng bộ trong ~1 giây.

## 3. Đưa lên GitHub

```bash
git init
git add .
git commit -m "AOV ban pick system"
git branch -M main
git remote add origin https://github.com/<username>/<repo-name>.git
git push -u origin main
```

## 4. Deploy lên Vercel

1. Vào https://vercel.com → **Add New Project** → import repo GitHub vừa tạo.
2. Ở bước cấu hình, mở **Environment Variables** và thêm:
   - `DATABASE_URL` = connection string Neon ở bước 1.
   - (tuỳ chọn) `CONTROL_PASSWORD` nếu bạn muốn bảo vệ trang `/control` sau này.
3. Bấm **Deploy**. Vercel tự nhận đây là project Next.js, không cần chỉnh build command.
4. Sau khi deploy xong, bạn sẽ có domain dạng `https://ten-du-an.vercel.app`.
   - Trang điều khiển: `https://ten-du-an.vercel.app/control`
   - Trang OBS: `https://ten-du-an.vercel.app/overlay`

> Bảng trong Neon chỉ cần tạo 1 lần (`npm run db:init` chạy từ máy local, trỏ tới cùng
> `DATABASE_URL` mà bạn khai báo trên Vercel) — không cần chạy lại mỗi lần deploy.

## 5. Gán vào OBS

Trong OBS: **Sources → + → Browser Source**
- URL: `https://ten-du-an.vercel.app/overlay`
- Width/Height: tuỳ layout stream của bạn (gợi ý 1920x1080)
- Tick **"Shutdown source when not visible"**: KHÔNG tick (để tránh mất đồng bộ khi chuyển scene)
- Nền trang overlay đã để trong suốt sẵn.

Bạn có thể tách overlay thành nhiều Browser Source riêng biệt (đặt vị trí khác nhau trên
canvas OBS) bằng query param `?view=`:
- `/overlay` (không query) hoặc `?view=all` — khối Ban/Pick + bảng trận đấu chính (như ảnh mẫu)
- `/overlay?view=lastpick-a` — Last Pick RIÊNG của Team A, đồng bộ trực tiếp mục "2. Last Pick" ở /control
- `/overlay?view=lastpick-b` — Last Pick RIÊNG của Team B
- `/overlay?view=lastpick` — Last Pick gọn 2 góc (cả 2 đội cùng khung, chỉ ván gần nhất)

## 6. Những điều cần biết khi dùng

- **Đổi bên Xanh/Đỏ theo ván**: theo luật thi đấu, 2 đội đổi bên giữa các ván. Ở Cột 1 khu
  vực Control, chọn đội nào đang đứng bên Xanh cho ván hiện tại — đội còn lại tự động là Đỏ.
  Tên đội/logo/đội hình được lưu độc lập theo "Team A / Team B" (set ở Phần 1) nên không bị
  lẫn khi đổi bên.
- **Thứ tự ban/pick mặc định**: định nghĩa trong `lib/draftSequence.js` — mô phỏng thể thức
  phổ biến (4 cấm + 5 chọn mỗi bên, có phase "swap" cuối để đổi tướng). Luật chi tiết của
  từng giải (kể cả AOGS26) có thể khác nhau theo mùa giải, hãy đối chiếu luật thi đấu chính
  thức và chỉnh lại mảng `DEFAULT_PHASES` trong file đó cho khớp nếu cần — không cần sửa gì
  thêm ở phần còn lại, code sẽ tự chạy theo thứ tự bạn khai báo.
- **Next / Previous**: chỉ dùng để di chuyển "con trỏ phase hiện tại" (hiển thị ô viền vàng +
  reset đồng hồ đếm ngược) — bạn vẫn có thể bấm vào BẤT KỲ ô ban/pick nào, bất cứ lúc nào, để
  gán tướng, không bắt buộc đúng thứ tự.
- **Phase Swap**: khi con trỏ phase đang ở bước cuối (loại `swap`), tab Draft chuyển sang chế
  độ chọn 2 ô pick của CÙNG một đội để hoán đổi vị trí cho nhau.
- **Reset**: chỉ xoá bàn cờ Draft (ban/pick) hiện tại, KHÔNG xoá thông tin đội hay Last Pick.
- **Quản lý tướng (Phần 4)**: danh sách được seed sẵn ~100+ tướng khi bạn load `/api/champions`
  lần đầu, nhưng game ra tướng mới liên tục — vào tab "4. Quản lý tướng" ở `/control` để
  thêm tướng mới / dán link ảnh / xoá tướng không cần.
- **Âm thanh (Phần 5)**: dán link nhạc nền + 2 hiệu ứng (kết thúc phase Cấm / kết thúc phase
  Chọn) ở tab "5. Âm thanh". Việc PHÁT nhạc thực tế diễn ra ở trang `/overlay` (vì đó là trang
  OBS capture, khán giả nghe được từ đó chứ không phải từ `/control`). Nhạc nền tự phát (lặp)
  từ lúc bấm Start lần đầu, chạy xuyên suốt qua Stop/Continue/Next, chỉ dừng khi bấm Reset.
  Hiệu ứng Cấm/Chọn phát đè lên (không dừng nhạc nền) mỗi khi 1 phase Cấm/Chọn kết thúc; phase
  Swap không có hiệu ứng riêng. Nếu OBS không tự phát âm thanh, kiểm tra lại thuộc tính
  Browser Source có đang bị tắt tiếng (mute) hay "Control audio via OBS" hay không.
