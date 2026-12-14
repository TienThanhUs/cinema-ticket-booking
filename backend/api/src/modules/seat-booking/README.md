# Seat Booking Core (`@cinema/api`)

Lõi đặt chỗ cho hệ thống Cinema Ticket Booking: sơ đồ ghế theo suất chiếu, giữ ghế có TTL, quy tắc chọn ghế, tạo đơn đặt chỗ, hủy đơn theo chính sách và xác nhận thanh toán nội bộ.

## Chức năng chính
- **Sơ đồ ghế**: Trả về sơ đồ ghế (`standard`, `vip`, `couple`) kèm trạng thái (`available`, `held`, `booked`) trong 1 truy vấn (không N+1, `< 100 ms`).
- **Giữ ghế có TTL & chống giữ ghế ảo**:
  - Giữ ghế trong transaction với `SELECT ... FOR UPDATE ORDER BY id ASC` trên `showtime_seats`.
  - Trước khi insert, giải phóng `is_active = false` cho các `seat_hold_items` và `booking_seats` đã quá hạn của đúng các ghế đang xử lý.
  - Hỗ trợ đổi ghế mượt mà: gửi `X-Hold-Token` (hoặc cùng `user_id`) trên cùng suất chiếu sẽ nhả hold cũ và tạo hold mới trong cùng transaction.
  - Giới hạn số hold `active` theo `user_id` (`MAX_ACTIVE_HOLDS_PER_USER`) và theo HMAC của IP (`MAX_ACTIVE_HOLDS_PER_IP` + `IP_HASH_SECRET`) ngoài `express-rate-limit`.
- **Quy tắc nghiệp vụ thuần (`rules.js`)**: Chống ghế trống đơn lẻ, bắt buộc chọn ghế đôi theo cặp, giới hạn số ghế mỗi lượt giữ (`MAX_SEATS_PER_HOLD`), tách hàm `calculateBookingTotal` để mở rộng bắp nước.
- **Đặt chỗ & Hủy vé**: Tạo `booking` (`pending -> paid / expired / cancelled`), sinh `booking_code` ngẫu nhiên 128-bit (`base64url`, 22 ký tự), kiểm tra quyền sở hữu (trả `404` nếu của người khác), hủy theo ngưỡng `BOOKING_CANCEL_CUTOFF_MINUTES`.
- **Adapter Checkout (`checkout-adapter.js`)**: Nối `checkout-service.js` với bảng `seat_holds` / `bookings` (`inspectHold`, `reserveForPayment`, `confirm`, `release`, `lookup`), khóa `showtime_seats` theo thứ tự `id` tăng dần.
- **Xác nhận thanh toán nội bộ**: Middleware `serviceAuth.js` tách biệt (dễ thay bằng webhook HMAC), idempotent khi đã `paid`, trả `409` và ghi log hoàn tiền nếu đã `expired`/`cancelled`.

## Danh sách Endpoint (`/api/v1`)
| Method | Endpoint | Mô tả |
| :--- | :--- | :--- |
| `GET` | `/api/v1/showtimes/:showtimeId/seats` | Lấy sơ đồ ghế & trạng thái theo suất chiếu |
| `POST` | `/api/v1/seat-holds` | Giữ ghế (hỗ trợ đổi ghế qua `X-Hold-Token`) |
| `DELETE` | `/api/v1/seat-holds/:holdId` | Nhả lượt giữ ghế |
| `POST` | `/api/v1/bookings` | Tạo booking từ lượt giữ hợp lệ |
| `GET` | `/api/v1/bookings/:id` | Xem chi tiết booking (chủ sở hữu) |
| `POST` | `/api/v1/bookings/:id/cancel` | Hủy booking theo chính sách |
| `POST` | `/api/v1/internal/bookings/:id/confirm-payment` | Endpoint nội bộ xác nhận thanh toán |

## Bảng dữ liệu (`cinema_api`)
- `showtimes` *(STUB tối thiểu)*
- `showtime_seats`
- `seat_holds`
- `seat_hold_items` *(partial unique index `WHERE is_active = true`)*
- `bookings`
- `booking_seats` *(partial unique index `WHERE is_active = true`)*

## Cách chạy kiểm thử
```bash
API_TEST_DATABASE_URL="postgresql://cinema:cinema_dev_password@localhost:5432/cinema_api_test" npm test --workspace=@cinema/api
```
