---
name: cinema-ui-design-system
description: >-
  Quy chuẩn thiết kế giao diện (UI Design System) dùng chung cho toàn bộ đồ án
  Cinema Ticket Booking System, lấy cảm hứng từ phong cách Editorial Monochrome
  & Pop-Art của AEON Beta Cinema (aeonbeta.com.vn), tuân thủ Tailwind CSS 4,
  shadcn/ui, WCAG AA và Agent.md. Kích hoạt khi thiết kế, xây dựng hoặc review
  bất kỳ trang/component frontend nào trong cinema-ticket-booking/frontend/.
---

# Cinema VN — UI Design System Skill (AEON Beta Editorial Style)

Tài liệu này là **quy chuẩn giao diện thống nhất cho cả 5 phần của đồ án** (`frontend/`). Mọi thành viên và AI agent khi tạo trang mới hoặc component mới phải tuân thủ các token, bố cục và nguyên tắc dưới đây để toàn hệ thống đồng nhất như một sản phẩm hoàn chỉnh.

---

## 1. Triết lý thị giác & Bảng màu (60–30–10, WCAG AA)

Phong cách **Editorial Monochrome + Pop-Art** (tham khảo `https://aeonbeta.com.vn/`): khung đen sắc nét ở đầu/cuối trang, thân nội dung trắng tinh sạch sẽ, tương phản cao, kết hợp điểm nhấn màu rực có kiểm soát cho phân loại độ tuổi và banner chuyên mục.

### 1.1. Design Tokens (đã khai báo trong `frontend/src/index.css`)
| Vai trò | Token / Class Tailwind | Giá trị Hex | Mục đích sử dụng |
| :--- | :--- | :--- | :--- |
| **Nền chính (60%)** | `bg-background` (`--background`) | `#FFFFFF` | Nền trang khách hàng, nền thẻ nội dung |
| **Nền phụ / Surface** | `bg-muted` (`--muted`) | `#F3F4F6` | Placeholder ảnh poster, nền khu vực quản trị, hover nhẹ |
| **Khung thương hiệu (30%)** | `bg-[#0D0D0D]` / `bg-secondary` | `#0D0D0D` | Header desktop, Hero banner, Sidebar Admin |
| **Footer** | `bg-black` | `#000000` | Footer tối giản toàn trang |
| **CTA chính (10% - nền sáng)** | `bg-primary text-primary-foreground` | `#0D0D0D` / `#FFFFFF` | Nút hành động chính trên nền trắng (`Button variant="default"`) |
| **CTA đảo màu (nền tối)** | `Button variant="invert"` | `#FFFFFF` / `#000000` | Nút nổi bật (`MUA VÉ`, `Đăng ký`) trên nền `#0D0D0D` |
| **Chữ chính / chữ phụ** | `text-foreground` / `text-muted-foreground` | `#0D0D0D` / `#52525B` | Đạt tương phản $\ge 7:1$ (vượt chuẩn WCAG AA) |
| **Đường viền** | `border-border` / `border-input` | `#E5E7EB` / `#D4D4D8` | Viền mảnh `1px`, vạch tab active dùng `border-b-[3px] border-foreground` |
| **Lỗi / Cảnh báo nguy hiểm** | `bg-destructive` / `#FA6E66` | `#DC2626` / `#FA6E66` | Thông báo lỗi form, nút xóa/hủy vé |

### 1.2. Badge phân loại độ tuổi (dùng sẵn `Badge` trong `@/components/ui/badge`)
| Nhãn | Variant | Nền | Chữ |
| :--- | :--- | :--- | :--- |
| `P` (Mọi lứa tuổi) | `ratingP` | `#61E883` | `#000000` |
| `T13` (Từ 13 tuổi) | `ratingT13` | `#FADC65` | `#000000` |
| `T16` (Từ 16 tuổi) | `ratingT16` | `#FAAB67` | `#000000` |
| `T18` (Từ 18 tuổi) | `ratingT18` | `#FA6E66` | `#FFFFFF` |

### 1.3. Quy tắc cấm (Anti-patterns)
- **KHÔNG** dùng gradient tím/hồng kiểu AI mặc định, không dùng glow/neon shadow, không dùng bo góc tròn `rounded-xl`/`rounded-full` trên nút/thẻ/input.
- **KHÔNG** viết file `.css` riêng lẻ cho từng page — chỉ dùng utility classes của **Tailwind CSS 4** và CSS variables trong `src/index.css`.
- **KHÔNG** chỉ dùng màu sắc để phân biệt trạng thái (ghế, đơn hàng, suất chiếu) — luôn đi kèm nhãn chữ hoặc icon.

---

## 2. Hình khối, Typography & Định dạng

- **Bo góc sắc nét (`0px`)**: Toàn bộ button, input, select, card, dialog, badge, poster và ô ghế dùng `rounded-none` (`--radius: 0px`).
- **Bề mặt phẳng**: Ưu tiên viền `1px solid #E5E7EB` hoặc tương phản nền đen/trắng thay vì `shadow-md`/`shadow-lg`.
- **Typography**:
  - Tiêu đề trang / chuyên mục: `text-2xl sm:text-3xl font-black uppercase tracking-tight`, kèm gạch chân mạnh `border-b-[3px] border-foreground pb-3`.
  - Tiêu đề phim trên thẻ: `text-base font-normal uppercase line-clamp-2`.
  - Số thứ hạng / chỉ số KPI Dashboard: `text-3xl sm:text-4xl font-black tabular-nums`.
- **Ngôn ngữ & Định dạng (`Intl`)**:
  - 100% **tiếng Việt có dấu** trên giao diện.
  - Tiền tệ & ngày giờ bắt buộc dùng helper trong `@cinema/shared` (`formatCurrency`, `formatDate`, `formatDateTime`) theo `vi-VN` và múi giờ `Asia/Ho_Chi_Minh` (ví dụ: `95.000 ₫`, `20/12/2026`, `19:30`).

---

## 3. Quy chuẩn Bố cục & Responsive

- **Mobile-First**: Kiểm tra kỹ 3 mốc màn hình khách hàng: **`360px`**, **`768px`**, **`1280px`**. Trang quản trị tối ưu từ **`768px`** trở lên.
- **Touch Target**: Mọi nút bấm, link điều hướng, ô chọn ghế trên thiết bị cảm ứng đạt tối thiểu **`44×44px`** (`min-h-11`).
- **Header khách hàng (`CustomerLayout`)**:
  - Desktop (`>= 768px`): Thanh dính `h-20` nền `#0D0D0D`, logo `CINEMA VN` căn giữa, menu chia 2 bên có vạch active `3px` màu trắng phía dưới.
  - Mobile (`< 768px`): Header gọn + **Bottom Navigation Bar** cố định màu trắng phía dưới (mục đang chọn chuyển nền `#0D0D0D` chữ trắng).
- **Footer khách hàng**: Nền `#000000`, danh sách chính sách căn giữa, wordmark `CINEMA VN` cỡ lớn ở đáy.
- **Khu vực quản trị (`AdminLayout`)**: Sidebar `#0D0D0D` cố định (`w-64`), mục active dùng nền trắng chữ đen (`bg-white text-black font-bold`), thanh top bar `#FFFFFF`, vùng nội dung nền `#F3F4F6`.

---

## 4. Hướng dẫn áp dụng theo từng Module của Đồ án

### 4.1. Component dùng chung (`frontend/src/components/ui/`)
Luôn tái sử dụng bộ component đã cài sẵn: `Button`, `Input`, `Label`, `Card`, `Badge`, `Alert`, `Skeleton`, `Table`, `Dialog`, `Select`.

### 4.2. Trang Phim & Lịch chiếu (Phần 2)
- **Hero Slider (Trang chủ)**: Nền `#0D0D0D` tràn ngang, poster tâm điểm ở giữa, nút `MUA VÉ` dùng `Button variant="invert" size="lg"`.
- **Tab phim (`Đang chiếu` / `Sắp chiếu`)**: Thanh tab 2 cột đường kẻ dưới `border-b`, tab active dùng `border-b-[3px] border-foreground font-bold`.
- **Lưới thẻ phim**: `grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-x-3 gap-y-8`.
  - Ảnh poster bắt buộc có `aspect-[2/3] w-full object-cover bg-muted` và **`loading="lazy"`** + **`alt`** mô tả tên phim để chống CLS.
  - Không thêm viền ngoài card poster; đặt badge độ tuổi (`ratingP`/`ratingT13`/`ratingT16`/`ratingT18`) phía dưới poster bên trái, tiêu đề phim viết hoa 2 dòng ngay dưới.

### 4.3. Sơ đồ ghế `SeatMap` & Đặt vé (Phần 3 & 4)
- Ô ghế hình vuông sắc nét (`rounded-none`), phân biệt rõ bằng **màu + ký hiệu/chú thích**:
  - Ghế trống (Thường / VIP / Đôi): viền đen hoặc khung rõ ràng, phân biệt loại ghế bằng độ dày viền/nhãn.
  - Đang chọn: nền `#0D0D0D` chữ `#FFFFFF`.
  - Đang có người giữ: nền `#FADC65` chữ `#000000` kèm icon đồng hồ.
  - Đã bán: nền `#E5E7EB` chữ `#9CA3AF` kèm dấu `×` (`disabled`).
- Thanh tóm tắt đơn đặt vé cố định gọn gàng ở đáy mobile hoặc cột phải desktop, nút `TIẾP TỤC` / `THANH TOÁN` dùng `Button variant="default" size="lg"`.

### 4.4. Biểu mẫu (Auth, Checkout, CRUD Admin — Phần 1, 2, 3)
- Bắt buộc dùng `react-hook-form` + `zodResolver` (schema từ `@cinema/shared`) + `noValidate`.
- Mọi ô nhập có `<Label htmlFor="...">`, lỗi đặt ngay bên dưới trường nhập với `aria-invalid`, `aria-describedby` và `role="alert"`.
- Hiển thị lỗi server qua `<Alert variant="destructive">` (`setError('root.server', ...)`).

### 4.5. Trạng thái bất đồng bộ, Hộp thoại xác nhận & Biểu đồ (Tất cả các phần)
- Đủ **4 trạng thái** trên mọi màn hình tải dữ liệu: `Loading` (`Skeleton`), `Success`, `Empty` (thông báo trống rõ ràng + CTA), `Error` (`Alert variant="destructive"` + nút thử lại).
- **Confirmation `Dialog`** bắt buộc trước mọi thao tác nguy hiểm/không hoàn tác (khóa tài khoản, xóa phim/rạp/suất chiếu, hủy vé).
- **Biểu đồ Recharts** (Thống kê Phần 1): dùng bảng màu tương phản cao (`#0D0D0D`, `#52525B`, `#61E883`, `#FAAB67`, `#FA6E66`), lưới nét mảnh `#E5E7EB`, tooltip góc vuông viền đen định dạng tiền `VND`.

---

## 5. Checklist nghiệm thu UI trước khi tạo Pull Request

- [ ] Dùng đúng token trong `src/index.css` và component trong `@/components/ui/*` (không hardcode màu lệch hệ).
- [ ] Góc vuông `0px` đồng nhất, không có drop-shadow hay gradient thừa.
- [ ] Hiển thị chuẩn ở `360px`, `768px`, `1280px`; không tràn ngang (`overflow-x`).
- [ ] Thao tác được bằng bàn phím (`Tab` / `Enter` / `Escape` đóng modal), vòng focus rõ ràng.
- [ ] Ảnh poster có `loading="lazy"`, `aspect-[2/3]`, và `alt` đầy đủ.
- [ ] Mọi route mới tách bundle bằng `React.lazy()`; `npm run build --workspace=@cinema/frontend` giữ initial chunk $\le 250\text{ KB}$ gzip.
