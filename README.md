# Bàn Cờ Meta – app đội hình TFT (PWA)

Web app dùng như app thật trên iPhone: tier list đội hình, chi tiết đội hình, xếp đội (team planner), ghép đồ.
Dữ liệu tướng, tộc/hệ, đồ và ảnh **tự tải theo set mới nhất** từ Community Dragon. Đổi set không cần sửa code.

## 1. Chạy thử trên máy tính

Cần Node.js 20 trở lên.

```bash
npm install
npm run dev
```

- Mở trên máy tính: http://localhost:5173
- Mở trên iPhone (cùng mạng Wi-Fi): http://<IP-máy-tính>:5173 (IP hiện trong cửa sổ lệnh, dòng `Network`)

## 2. Đưa lên GitHub Pages

1. Tạo repo mới trên GitHub, ví dụ `ban-co-meta` (tài khoản DyKhanhnehi).
2. Đẩy code lên nhánh `main`:
   ```bash
   git init
   git add .
   git commit -m "Bàn Cờ Meta v0.1"
   git branch -M main
   git remote add origin https://github.com/DyKhanhnehi/ban-co-meta.git
   git push -u origin main
   ```
3. Trên GitHub: **Settings › Pages › Build and deployment › Source** chọn **GitHub Actions**.
4. Đợi tab **Actions** chạy xong (khoảng 1 phút). App nằm ở `https://dykhanhnehi.github.io/ban-co-meta/`.

Mỗi lần push lên `main` là app tự cập nhật.

## 3. Cài lên iPhone

1. Mở link app bằng **Safari**.
2. Bấm nút Chia sẻ › **Thêm vào MH chính**.
3. Mở từ biểu tượng trên màn hình chính: app chạy toàn màn hình, mất mạng vẫn xem được (sau lần mở đầu tiên).

**Tra nhanh khi đang chơi TFT:** vuốt ngang thanh dưới đáy màn hình để chuyển qua lại giữa TFT và Bàn Cờ Meta.
App luôn mở lại đúng màn đang xem dở. Đội hình hay chơi thì bấm ★ để ghim lên đầu.

## 4. Thêm đội hình meta

Cách dễ nhất (không cần biết tên mã tướng):

1. Trong app, vào **Xếp đội**, đặt tướng, chọn đồ, đánh dấu chủ lực.
2. Bấm **Lưu**, điền tên, hạng (S/A/B/C), lối chơi, lộ trình. Đội hình hiện ngay trong Meta › Của tôi (chỉ trên máy đó).
3. Muốn mọi người cùng thấy: ở màn Meta bấm **Chép JSON đội hình của tôi**, dán đè vào `public/comps.json`, rồi push lên GitHub.

Mỗi đội hình trong `public/comps.json` có dạng:

```json
{
  "id": "phap-su-len-8",
  "name": "Pháp Sư lên 8",
  "tier": "S",
  "difficulty": "Trung bình",
  "style": "Lên 8",
  "units": [
    { "id": "TFT19_TenTuong", "row": 3, "col": 0, "carry": true, "items": ["TFT_Item_JeweledGauntlet"] }
  ],
  "augments": ["Lõi kinh tế"],
  "plan": { "early": "…", "mid": "…", "late": "…" },
  "when": ["Có sẵn Gậy phép đầu game"]
}
```

- `id` của tướng/đồ là mã của Riot (ví dụ `TFT19_…`). Dùng Xếp đội + Chép JSON để khỏi phải tra mã.
- `row`: 0 = hàng trên cùng (gần đối thủ) đến 3 = hàng cuối. `col`: 0 đến 6.
- `patch` ở đầu file hiện trên app (ví dụ `"19.1"`). Đổi bản thì sửa lại.

Mục **Gợi ý tự động theo tộc/hệ** do app tự ghép từ tộc/hệ, **không phải số liệu meta**. Dùng để tham khảo khi chưa có đội hình.

## 4b. Số liệu meta tự động (như MetaTFT)

Workflow `.github/workflows/collect.yml` chạy 4 lần mỗi ngày:

1. Lấy người chơi Thách Đấu → Cao Thủ ở NA, EUW, EUNE, KR, VN2 (Riot API).
2. Tải trận xếp hạng 3 ngày gần nhất, bỏ trận đã tải.
3. Tổng hợp: đội hình, tướng, trang bị (có biến động thứ hạng), tộc/hệ theo mốc, nâng cấp theo 2-1 / 3-2 / 4-2.
4. Tự suy ra tộc/hệ của từng tướng và mốc kích hoạt từ trận (bù cho Data Dragon Set 19).
5. Ghi `public/stats/latest.json`, commit và deploy lại app.

Cần secret `RIOT_API_KEY`: repo › Settings › Secrets and variables › Actions › New repository secret.
Chưa có secret thì workflow vẫn chạy nhưng bỏ qua bước thu thập.
Chạy tay: tab Actions › "Thu thập số liệu meta" › Run workflow.

Không làm được (giới hạn của Riot API / iOS): theo dõi trong trận, đội hình đầu trận (giai đoạn 2–5).

Kiểm thử trên máy với Riot API giả:
```bash
node scripts/mock/server.mjs 8787
RIOT_API_KEY=TEST-KEY RIOT_BASE=http://localhost:8787 RATE_LIMITS=40:1,400:10 MAX_MINUTES=1 node scripts/collect.mjs
```
(Nhớ xoá `data/` và `public/stats/latest.json` sinh ra từ dữ liệu giả trước khi commit.)

## 5. Cấu trúc code

```
src/
  data/parse.ts      rút gọn file JSON Community Dragon (set mới nhất, tướng, tộc/hệ, đồ)
  data/gameData.ts   tải dữ liệu, lưu trên máy, tự tải lại sau 6 giờ
  data/comps.ts      đếm tộc/hệ, gợi ý tự động, mã chia sẻ link
  data/ddragon.ts    dữ liệu Set mới từ Data Dragon của Riot
  data/stats.ts      đọc số liệu meta, khớp mã, bổ sung tộc/hệ
  screens/Rankings   bảng xếp hạng Tướng / Trang bị / Tộc hệ / Nâng cấp
scripts/
  collect.mjs        thu thập trận qua Riot API (chạy trong GitHub Actions)
  aggregate.mjs      tổng hợp số liệu
  screens/           Meta, CompDetail, Planner, Items
  components/        Board (bàn cờ 4x7), Hex, ItemIcon, TraitChip, Sheet
public/
  comps.json         danh sách đội hình meta
  sw.js              service worker (mở nhanh, dùng khi mất mạng)
```

- **VI/EN** ở góc trên đổi ngôn ngữ tên tướng/đồ. Nếu Community Dragon không có bản tiếng Việt, app tự dùng tiếng Anh.
- **Nút ↻** tải lại dữ liệu ngay (dùng khi Riot vừa ra bản mới).

## 6. Giai đoạn sau

- **Giai đoạn 2:** bọc bằng Capacitor thành app iOS, thêm cửa sổ nổi PiP (cần tài khoản Apple Developer).
- **Giai đoạn 3:** thống kê Top 4 / hạng trung bình từ Riot API (cần đăng ký app với Riot), bản Android có bong bóng nổi.

---

Bàn Cờ Meta was created under Riot Games' "Legal Jibber Jabber" policy using assets owned by Riot Games.
Riot Games does not endorse or sponsor this project.
