# Seat Booking Frontend Feature (`@cinema/frontend`)

Giao diện chọn ghế, giữ ghế có đếm ngược, đồng bộ trạng thái ghế bằng polling và xem/hủy đơn đặt chỗ.

## Thành phần chính
- `SeatMap.jsx`: Sơ đồ ghế responsive (`360px / 768px / 1280px`), hỗ trợ bàn phím (`Arrow*`, `Enter`/`Space`), `aria-label` chi tiết, chú thích loại ghế (`thường`, `VIP`, `đôi`) và trạng thái (`Trống`, `Đang chọn`, `Đang giữ`, `Đã đặt`).
- `SeatSelectionPage.jsx`: Trang `/showtimes/:showtimeId/seats` dùng TanStack Query polling mỗi 4 giây, xử lý `409 Conflict` bằng thông báo rõ ràng + làm mới sơ đồ, hiển thị `HoldCountdown`, hỗ trợ chuyển sang `/checkout?holdId=...` hoặc tạo booking trực tiếp.
- `BookingDetailPage.jsx`: Trang `/bookings/:id` xem chi tiết đơn và hủy đơn có hộp thoại xác nhận (`ConfirmDialog`).
- `tokenStore.js`: Lưu `holdToken` và `guestToken` chỉ trong bộ nhớ ứng dụng (không dùng `localStorage`).

## Cách chạy kiểm thử
```bash
npm test --workspace=@cinema/frontend
```
