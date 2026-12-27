# Kiểm thử Hiệu năng (Lighthouse), Responsive, Accessibility & So sánh CSR vs SSR

Báo cáo tổng hợp kết quả đo đạc hiệu năng Lighthouse, kiểm tra hiển thị Responsive trên 3 kích thước màn hình, đánh giá khả năng truy cập (Accessibility — WCAG 2.1 AA) và so sánh định lượng giữa **CSR** và **SSR** cho hệ thống **Cinema Ticket Booking System**.

## 1. Môi trường và phương pháp đo

- **Môi trường**: Bản dựng production chạy qua Docker Compose (`nginx:alpine` phục vụ SPA React + Vite build trên `http://localhost:5173`, proxy `/api` và `/share/movies/` tới dịch vụ `api` Express + PostgreSQL 17).
- **Công cụ**:
  - **Lighthouse CLI** (Chrome Headless): chạy **3 lần và lấy trung vị (median)** cho 3 trang trọng tâm (Trang chủ `/`, Chi tiết phim CSR `/movies/:id`, Trang chia sẻ SSR `/share/movies/:slug`) trên cả **Desktop** (`--preset=desktop`) và **Mobile** (giả lập mạng/CPU di động mặc định).
  - **Playwright + `axe-core`**: kiểm tra tràn ngang (`scrollWidth <= innerWidth`), thuộc tính `alt` ảnh, tương phản màu, ARIA và quy tắc WCAG 2.0/2.1 mức A & AA trên 3 kích thước **360 px**, **768 px**, **1280 px**.
  - **HTTP inspection**: kiểm tra header nén (`Content-Encoding: gzip`), cache (`Cache-Control`), và nội dung HTML thô khi không thực thi JavaScript.

---

## 2. Kết quả đo Lighthouse và kích thước Bundle (Mục 3.3)

### 2.1. Điểm Lighthouse theo từng trang

| Trang                       | Thiết bị    | Performance | Accessibility | Best Practices |     SEO | TTFB |    FCP |      LCP |   TBT |    CLS |     Transfer | Requests |
| --------------------------- | ----------- | ----------: | ------------: | -------------: | ------: | ---: | -----: | -------: | ----: | -----: | -----------: | -------: |
| `/` (Trang chủ)             | **Desktop** |      **99** |       **100** |             96 | **100** | 3 ms | 370 ms |   766 ms |  0 ms | 0.0000 | 2,535.6 KB\* |       26 |
| `/` (Trang chủ)             | **Mobile**  |      **94** |       **100** |             96 | **100** | 2 ms | 758 ms | 3,149 ms | 11 ms | 0.0000 | 2,535.6 KB\* |       26 |
| `/movies/:id` (CSR)         | **Desktop** |      **98** |       **100** |             96 | **100** | 2 ms | 373 ms | 1,073 ms |  0 ms | 0.0126 |     412.5 KB |       25 |
| `/movies/:id` (CSR)         | **Mobile**  |      **88** |       **100** |             96 | **100** | 3 ms | 759 ms | 3,970 ms | 22 ms | 0.0000 |     412.5 KB |       25 |
| `/share/movies/:slug` (SSR) | **Desktop** |     **100** |       **100** |        **100** |      92 | 7 ms | 175 ms |   737 ms |  0 ms | 0.0000 |     207.4 KB |        3 |
| `/share/movies/:slug` (SSR) | **Mobile**  |      **97** |       **100** |        **100** |      92 | 8 ms | 646 ms | 2,507 ms |  0 ms | 0.0000 |     207.4 KB |        3 |
| `/showtimes`                | Desktop     |     **100** |       **100** |             96 | **100** | 2 ms | 375 ms |   654 ms |  0 ms | 0.0038 |     207.6 KB |       26 |
| `/showtimes`                | Mobile      |      **97** |       **100** |             96 | **100** | 2 ms | 761 ms | 2,651 ms | 41 ms | 0.0000 |     207.6 KB |       26 |
| `/booking-lookup`           | Desktop     |     **100** |       **100** |             96 | **100** | 2 ms | 208 ms |   632 ms |  0 ms | 0.0038 |     203.2 KB |       25 |
| `/booking-lookup`           | Mobile      |      **97** |       **100** |             96 | **100** | 2 ms | 758 ms | 2,625 ms | 21 ms | 0.0110 |     203.2 KB |       25 |
| `/showtimes/:id/seats`      | Desktop     |     **100** |       **100** |             96 | **100** | 2 ms | 207 ms |   641 ms |  0 ms | 0.0083 |     212.3 KB |       27 |
| `/login`                    | Desktop     |     **100** |       **100** |             96 | **100** | 2 ms | 209 ms |   209 ms |  0 ms | 0.0038 |     201.2 KB |       25 |

> \*Ghi chú:
>
> - **Trang chủ Desktop đạt 99/100** (vượt xa yêu cầu tối thiểu ≥ 80 của Đặc tả Mục 3.3).
> - Dung lượng transfer của Trang chủ (`2,535.6 KB`) chủ yếu do 1 ảnh poster phim mẫu lưu ngoài AWS S3 (~`1.96 MB`), trong khi toàn bộ tài nguyên mã nguồn ứng dụng (HTML + JS + CSS + API đã nén gzip) chỉ khoảng **`201 – 212 KB`**.
> - Điểm Best Practices trên SPA là **96/100** do khách chưa đăng nhập gọi kiểm tra phiên `POST /api/v1/auth/refresh` (HttpOnly cookie) nhận mã `401 Unauthorized` theo đúng thiết kế bảo mật JWT/Refresh Token.

### 2.2. Tách bundle theo route và nén Gzip

- Toàn bộ route của SPA được tách bằng `React.lazy` trong `frontend/src/App.jsx` (các trang nặng như `ReportsDashboardPage` chứa Recharts `114.10 KB gzip` chỉ tải khi quản trị viên truy cập `/admin/reports`).
- Dung lượng gói tải ban đầu (Vite production build + Nginx `gzip` & `Cache-Control: public, max-age=31536000, immutable`):
  - Entry JS chính (`index-*.js`): `408.29 KB` raw → **`127.96 KB` gzip**.
  - CSS chính (`index-*.css`): `56.93 KB` raw → **`~9.5 KB` gzip**.
  - Tổng lượng tải ban đầu toàn trang SPA (đo trên `/login`, `/booking-lookup`, `/showtimes`): **`201.2 – 207.6 KB` gzip** → **Đạt yêu cầu ≤ 250 KB (gzip)**.
- API Express bật middleware `compression`, trả `Content-Encoding: gzip` cho danh sách phim/suất chiếu và trang SSR.

---

## 3. Kiểm tra Responsive và Accessibility (Mục 3.4)

### 3.1. Kết quả kiểm tra Responsive trên 3 kích thước màn hình

| Nhóm trang | Tuyến đường kiểm tra                                                     |       Mobile (`360 px`) | Tablet (`768 px`) | Desktop (`1280 px`) | Ảnh thiếu `alt` / vỡ |
| ---------- | ------------------------------------------------------------------------ | ----------------------: | ----------------: | ------------------: | -------------------: |
| Khách hàng | `/` (Trang chủ)                                                          |               0 px tràn |         0 px tràn |           0 px tràn |                0 / 0 |
| Khách hàng | `/showtimes` (Lịch chiếu)                                                |               0 px tràn |         0 px tràn |           0 px tràn |                0 / 0 |
| Khách hàng | `/movies/:id` (Chi tiết phim CSR)                                        |               0 px tràn |         0 px tràn |           0 px tràn |                0 / 0 |
| Khách hàng | `/share/movies/:slug` (Chia sẻ SSR)                                      |               0 px tràn |         0 px tràn |           0 px tràn |                0 / 0 |
| Khách hàng | `/showtimes/:id/seats` (Chọn ghế)                                        |               0 px tràn |         0 px tràn |           0 px tràn |                0 / 0 |
| Khách hàng | `/booking-lookup` (Tra cứu vé)                                           |               0 px tràn |         0 px tràn |           0 px tràn |                0 / 0 |
| Khách hàng | `/login`, `/register`                                                    |               0 px tràn |         0 px tràn |           0 px tràn |                0 / 0 |
| Quản trị   | `/admin/reports`, `/admin/movies`, `/admin/showtimes`, `/admin/bookings` | — _(từ tablet trở lên)_ |         0 px tràn |           0 px tràn |                0 / 0 |

### 3.2. Kết quả kiểm tra Accessibility (WCAG 2.1 AA)

- **Kiểm tra tự động bằng `axe-core` (WCAG 2.0/2.1 A & AA + Best Practice)**: **0 vi phạm** trên cả Desktop và Mobile đối với toàn bộ 8 trang khách hàng; **Lighthouse Accessibility đạt 100/100** trên tất cả các trang đo.
- **Tương phản màu (WCAG AA ≥ 4.5:1)**: toàn bộ văn bản chính, nút thao tác và nhãn phân loại độ tuổi (`P`, `T13`, `T16`, `T18` dùng chữ đen trên nền màu ngữ nghĩa đạt ≥ `6.70:1`) đều vượt ngưỡng AA.
- **Điều hướng bàn phím**:
  - Hỗ trợ liên kết bỏ qua điều hướng (`Chuyển đến nội dung chính`), không có thẻ tương tác lồng nhau (`<a><button>` = 0), thứ tự `Tab` tuần tự không bị dừng lặp.
  - Ô tìm kiếm phim (`#movie-search`) thao tác đầy đủ bằng `ArrowDown` / `ArrowUp` / `Enter` / `Escape`.
  - Sơ đồ ghế (`SeatMap`) hỗ trợ điều hướng 4 hướng bằng phím mũi tên, trạng thái `aria-selected` hợp lệ trên `role="gridcell"`, phân biệt bằng cả màu sắc + biểu tượng + nhãn chữ.
- **Biểu mẫu & Định dạng**:
  - Các biểu mẫu đăng nhập, đăng ký, tra cứu vé đều có `<label>` gắn `htmlFor`/`id` và thông báo lỗi `role="alert"` cạnh trường nhập.
  - Tiền tệ (`95.000 ₫`), ngày (`26/12/2026`), giờ (`19:30`) hiển thị đồng nhất qua `Intl` theo múi giờ `Asia/Ho_Chi_Minh`.

### 3.3. Ảnh chụp màn hình Desktop (`1280 px`) & Mobile (`360 px`)

| Trang chủ — Desktop (1280 px)                              | Trang chủ — Mobile (360 px)                             |
| ---------------------------------------------------------- | ------------------------------------------------------- |
| ![Trang chủ Desktop](./images/audit/home-desktop-1280.png) | ![Trang chủ Mobile](./images/audit/home-mobile-360.png) |

| Chi tiết phim CSR — Desktop (1280 px)                                      | Chi tiết phim CSR — Mobile (360 px)                                     |
| -------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| ![Chi tiết phim CSR Desktop](./images/audit/movie-detail-desktop-1280.png) | ![Chi tiết phim CSR Mobile](./images/audit/movie-detail-mobile-360.png) |

| Trang chia sẻ SSR — Desktop (1280 px)                                         | Trang chia sẻ SSR — Mobile (360 px)                                        |
| ----------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| ![Trang chia sẻ SSR Desktop](./images/audit/movie-share-ssr-desktop-1280.png) | ![Trang chia sẻ SSR Mobile](./images/audit/movie-share-ssr-mobile-360.png) |

---

## 4. So sánh định lượng CSR vs SSR (Mục 4.1)

Đối chiếu trực tiếp cùng một nội dung phim (_Avengers: Ngày Tận Thế_) giữa trang **CSR SPA** (`/movies/22222222-2222-4222-8222-222222222214`) và trang **SSR Express HTML** (`/share/movies/avengers-ngay-tan-the`):

| Tiêu chí đo                             |                                   CSR (`/movies/:id`) — Desktop |                                                                      SSR (`/share/movies/:slug`) — Desktop |          CSR — Mobile |                         SSR — Mobile |
| --------------------------------------- | --------------------------------------------------------------: | ---------------------------------------------------------------------------------------------------------: | --------------------: | -----------------------------------: |
| **HTML phản hồi gốc (`curl` / tắt JS)** | `418 B` (chỉ `<div id="root">`, không có tên phim & Open Graph) | **`~3.5 KB` (`2.2 KB` gzip)**, đầy đủ `<title>`, `meta description`, `og:*`, `twitter:*`, ảnh & mô tả phim |                     — |                                    — |
| **Header Cache & Bảo mật**              |                                  Không cache HTML; CSP mặc định |                               `Cache-Control: public, max-age=60, s-maxage=300`; `CSP: default-src 'none'` |                     — |                                    — |
| **TTFB**                                |                                         `2 ms` (tệp tĩnh Nginx) |                                                                           `7 ms` (truy vấn DB + sinh HTML) |                `3 ms` |                               `8 ms` |
| **FCP**                                 |                                                        `373 ms` |                                                                         **`175 ms`** (nhanh hơn **53.1%**) |              `759 ms` |   **`646 ms`** (nhanh hơn **14.9%**) |
| **LCP**                                 |                                                      `1,073 ms` |                                                                         **`737 ms`** (nhanh hơn **31.3%**) |            `3,970 ms` | **`2,507 ms`** (nhanh hơn **36.9%**) |
| **TBT**                                 |                                                          `0 ms` |                                                                                                     `0 ms` |               `22 ms` |                           **`0 ms`** |
| **CLS**                                 |                                                        `0.0126` |                                                                                               **`0.0000`** |              `0.0000` |                             `0.0000` |
| **Tổng dung lượng tải**                 |                                                      `412.5 KB` |                                                                         **`207.4 KB`** (nhẹ hơn **49.7%**) |            `412.5 KB` |                       **`207.4 KB`** |
| **Số HTTP Requests**                    |                                                            `25` |                                                                                 **`3`** (ít hơn **88.0%**) |                  `25` |                              **`3`** |
| **Lighthouse Perf / A11y / BP / SEO**   |                                           `98 / 100 / 96 / 100` |                                                                                 **`100 / 100 / 100 / 92`** | `88 / 100 / 96 / 100` |            **`97 / 100 / 100 / 92`** |

### Phân tích lựa chọn kiến trúc kết hợp CSR + SSR

- **Chọn CSR (React SPA) cho toàn bộ ứng dụng chính** (xem lịch chiếu, chọn ghế, giữ ghế đếm ngược, thanh toán, quản trị):
  - Tương tác giàu trạng thái cục bộ và đồng bộ liên tục (sơ đồ ghế, bộ lọc kết hợp, cache phía client bằng TanStack Query, chuyển trang tức thì không tải lại khung giao diện).
  - Tách biệt hoàn toàn giao diện tĩnh (deploy lên CDN/Vercel) với các dịch vụ REST API phía sau.
- **Chọn SSR (Express render HTML trực tiếp) riêng cho trang chia sẻ `/share/movies/:slug`**:
  - Các bot mạng xã hội (Facebook, Zalo, X, Telegram) và công cụ tìm kiếm không cần chạy JavaScript vẫn đọc được ngay `<title>`, `og:title`, `og:description`, `og:image` và hiển thị thẻ xem trước đẹp.
  - Nhẹ hơn gần **50%** tổng dung lượng (chỉ **3 request** so với **25 request**), **FCP nhanh hơn 53%** trên Desktop và **LCP nhanh hơn 37%** trên Mobile, đồng thời có thể cache ở tầng CDN (`s-maxage=300`).

---

## 5. Hướng dẫn chạy lại kiểm thử

```bash
# 1. Khởi chạy hệ thống bản production local
docker compose up -d --build

# 2. Chạy kiểm thử tự động Responsive (360/768/1280px), A11y cơ bản và CSR vs SSR
npx playwright test tests/responsive-a11y-ssr.spec.js --config=e2e/playwright.config.js

# 3. Chạy đo Lighthouse (mặc định 3 lần/trang lấy trung vị, lưu báo cáo tại e2e/test-results/lighthouse/)
node e2e/scripts/audit-lighthouse.js

# Đo trên URL triển khai cloud (tùy chọn)
AUDIT_BASE_URL=https://<your-vercel-url> node e2e/scripts/audit-lighthouse.js
```
