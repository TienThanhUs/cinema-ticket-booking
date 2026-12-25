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
| `GET` | `/api/v1/bookings/me` | Lịch sử của khách hàng đang đăng nhập, phân trang theo `page`, `pageSize` |
| `POST` | `/api/v1/bookings/lookup` | Tra cứu bằng mã đặt chỗ, trả thêm `cancellation.bookingId` nếu chủ vé được phép hủy |
| `GET` | `/api/v1/bookings/:id` | Xem chi tiết booking (chủ sở hữu) |
| `POST` | `/api/v1/bookings/:id/cancel` | Hủy booking theo chính sách |
| `POST` | `/api/v1/internal/bookings/:id/confirm-payment` | Endpoint nội bộ xác nhận thanh toán |

## Kiểm tra lịch sử và hủy vé

Chạy với API và trang khách hàng trong Compose mặc định. Bộ fixture `docker-compose.checkout-test.yml` dùng adapter riêng cho checkout. Các bước dưới đây cần adapter đặt vé thật và thanh toán giả lập.

| Tình huống | Thao tác | Kết quả cần thấy |
| --- | --- | --- |
| Khách hàng | Đăng nhập, đặt và thanh toán vé, mở `/profile`, chọn **Xem chi tiết** và xác nhận hủy | Lịch sử chuyển từ **Đã thanh toán** sang **Đã hủy**. Ghế vừa hủy có thể chọn lại. |
| Khách vãng lai | Đặt và thanh toán, giữ phiên trên trình duyệt, nhập mã ở `/booking-lookup`, xác nhận hủy | Tra cứu lại hiện **Đã hủy**. Ghế vừa hủy được mở bán lại. |
| Phiên khác | Mở cửa sổ riêng tư mới, nhập cùng mã trước khi chủ vé hủy | Tra cứu được trạng thái và email đã che. Kết quả không có trường `cancellation` và trang không hiện nút hủy. |
| Quá hạn | Để suất chiếu vượt mốc cho phép hủy sau khi đã tra cứu rồi gửi yêu cầu hủy | API kiểm tra lại tại thời điểm hủy và trả `409`. Vé và ghế giữ nguyên trạng thái. |

`GET /api/v1/bookings/me` lấy tài khoản từ JWT và trả `{ data, meta: { page, pageSize, total } }`. Mặc định mỗi trang có 20 đơn, tối đa 100. Khi không có vé, API trả `200` với `data: []` và `total: 0`.

Để kiểm tra lại trên PostgreSQL, đặt `API_TEST_DATABASE_URL` trỏ đến **database test riêng**. Suite dọn dữ liệu đặt vé trước mỗi ca. Từ thư mục gốc, chạy:

```bash
npm exec --workspace=@cinema/api -- vitest run tests/seat-booking-integration.test.js
npm exec --workspace=@cinema/frontend -- vitest run tests/ProfileBookingHistory.test.jsx tests/seat-map.test.jsx tests/checkout.test.jsx
```

Các ca `cancellation from booking lookup` kiểm tra tài khoản khác, phiên khách và hạn hủy. Ca `GET /api/v1/bookings/me` kiểm tra phân trang và quyền truy cập. Hai ca checkout trong cùng suite kiểm tra trạng thái sau thanh toán và sau hủy.

### Chạy lại hai luồng trên Chromium

Chỉ dùng stack Compose cục bộ dành riêng cho demo với dữ liệu seed. Test tạo đơn, gửi email tới Mailpit và hủy vé vừa tạo. Chọn suất chiếu mẫu thứ hai còn trong thời hạn hủy, có ghế A3, A4, B1, B2 trống. Đặt `E2E_CUSTOMER_PASSWORD` bằng mật khẩu của tài khoản khách hàng mẫu trong `03_auth_users.js` trước khi chạy. Các biến sau dùng cú pháp PowerShell:

```powershell
$env:E2E_BASE_URL = 'http://localhost:5173'
$env:E2E_REAL_BOOKINGS = '1'
npm run test:e2e --workspace=@cinema/e2e -- booking-cancellation.spec.js --workers=1
```

Ca khách hàng tìm đúng đơn theo mã vừa thanh toán trong Profile. Ca khách vãng lai mở thêm một phiên trình duyệt độc lập để xác nhận rằng biết mã vé chỉ cho phép tra cứu. Cả hai ca đều mở lại sơ đồ ghế sau khi hủy. Suite tự bỏ qua khi chưa bật `E2E_REAL_BOOKINGS` để tránh chạy nhầm trên stack fixture.

### Kết quả đối chiếu ngày 25/12/2026

Kiểm tra sau khi [PR lịch sử đặt vé](https://github.com/TienThanhUs/cinema-ticket-booking/pull/10) và [PR hủy vé](https://github.com/TienThanhUs/cinema-ticket-booking/pull/11) đã được merge. Mốc gốc là `7379fc9`, kèm bản sửa seed dùng lại thể loại khoa học viễn tưởng của danh mục.

- **API trên Linux, Node 22 và PostgreSQL 17**: `npm test --workspace=@cinema/api` đạt 148/148 ca, gồm 22 ca tích hợp đặt vé. Coverage đạt 65,63% câu lệnh, 61,45% nhánh, 62,64% hàm và 67,19% dòng.
- **Frontend**: `npm test --workspace=@cinema/frontend` đạt 64/64 ca. Build và ESLint thành công. Tạo lại OpenAPI cho kết quả trùng với bản trong Git. Redocly báo 6 cảnh báo ở các route khác.
- **Độ trễ sơ đồ ghế**: Trên Windows với Node 24 và PostgreSQL trong Docker, hai lần chạy có coverage đo 117,9 ms và 108,4 ms. Lần thứ hai có hai worker thoát bất thường. Ca này đạt trên Linux với cùng ngưỡng 100 ms.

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
