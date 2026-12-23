# Bắp nước và checkout

API sở hữu danh mục bắp nước, bản ghi checkout và biên nhận webhook. Các schema nằm trong `@cinema/shared`. Chạy `npm run openapi` từ gốc để cập nhật Swagger.

| Route                                | Dữ liệu và quyền                                                               |
| ------------------------------------ | ------------------------------------------------------------------------------ |
| `GET /api/v1/concessions`            | Danh mục đang bán có phân trang                                                |
| `/api/v1/admin/concessions`          | Danh sách, xem món, thêm, sửa và ngừng bán với role `admin`                    |
| `GET /api/v1/checkout-holds/:id`     | Ghế, giá vé và thời hạn giữ ghế của phiên hiện tại                             |
| `POST /api/v1/checkouts`             | Tính giá từ ghế và bắp nước, lưu bản chụp giá và món, trả 409 khi giá thay đổi |
| `GET /api/v1/checkouts/:id`          | Trạng thái và mã đặt chỗ cho chủ phiên                                         |
| `POST /api/v1/checkouts/:id/payment` | Giữ quyền trên ghế cho giao dịch rồi xếp lịch xử lý                            |
| `POST /api/v1/bookings/lookup`       | Tra cứu theo mã đặt chỗ, giới hạn 10 lượt mỗi phút theo IP                     |
| `POST /internal/v1/webhooks/payment` | Nhận kết quả được ký HMAC từ payment                                           |

## Tích hợp với phần của nhóm

Cấu hình `INTEGRATION_MODULE` trỏ tới module ESM tính từ thư mục chạy `backend/api`, hoặc truyền trực tiếp các adapter vào `createApp()`.

- `installAuth(app)` gắn middleware auth. `identity(req)` trả `null` cho guest hoặc `{ id, role, contact: { name, email } }`. Nếu dựa vào `req.user`, dùng cùng dạng dữ liệu. Token không hợp lệ phải trả 401. Frontend auth đăng ký hàm lấy token trong bộ nhớ qua `setAccessTokenProvider`.
- Module giữ ghế gọi `getGuestSession(req, res, { create: true, secure })` khi tạo lượt giữ guest và dùng chính phiên này để xác minh chủ lượt giữ. Lưu bản băm token. Điều hướng sang `/checkout?holdId=<uuid>`.
- `booking.inspectHold(trx, { holdId, userId?, guestToken? })` trả dữ liệu theo `holdDetails` hoặc `null`. Thời hạn dùng ISO UTC. `booking.reserveForPayment(trx, { holdId, checkoutId, expiresAt, userId?, guestToken? })` phải chiếm lượt giữ hợp lệ một cách nguyên tử và trả 409 khi đã bị dùng. Giữ ghế ở trạng thái đang thanh toán cho đến khi có kết quả từ payment. Một thành công ghi trước hạn có thể đến API sau hạn.
- `booking.confirm(trx, { holdId, checkoutId, attemptId, userId, contact, hold, items, total })` tạo đúng một đơn cho checkout và trả mã đặt chỗ ngẫu nhiên tối thiểu 128 bit, mã hóa base64url. `booking.release(trx, { holdId, checkoutId, status })` giải phóng lượt giữ sau thất bại hoặc hết hạn. Các thao tác dùng transaction được truyền vào để kết quả webhook và đơn được chốt cùng nhau.
- `booking.lookup(db, { code })` trả trường theo `bookingView` kèm `email` tùy chọn. API chọn trường cho phép và che email trước khi gửi cho khách. Module đặt chỗ tiếp tục sở hữu hủy vé và hoàn tiền.
- Tra cứu chỉ trả `cancellation.bookingId` cho chủ đơn còn đủ điều kiện hủy. `POST /api/v1/bookings/:id/cancel` kiểm tra lại quyền sở hữu và thời hạn. Nếu dùng cookie `cinema_guest`, yêu cầu phải có `Origin` được phép.
- Khi thành công, worker gửi `ticketEvent` qua endpoint nội bộ của notification. Xem [hợp đồng nhận vé](../../../notification/README.md).

## Kiểm thử

Dùng `API_TEST_DATABASE_URL` trỏ tới DB có hậu tố `_test`. Vitest và Supertest kiểm tra CRUD, quyền sở hữu, giá, giữ ghế đồng thời, chữ ký và gửi lại webhook, thất bại và đối soát. Compose overlay chỉ bật adapter fixture trong môi trường kiểm thử cô lập.
