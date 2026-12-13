# Kiểm thử phần Âu Bảo Trân

Kiểm thử cục bộ trên Docker Compose với PostgreSQL 17, Mailpit và các adapter fixture. Checkout được kiểm chứng với fixture cho auth, giữ ghế, đặt chỗ và nhận email. Các module của nhóm cần được nối trước khi nghiệm thu trên bản triển khai chung.

| Hạng mục               | Kết quả                                                                                                                                                      |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Vitest và Supertest    | 49 ca đạt, gồm hai PostgreSQL test database                                                                                                                  |
| Coverage `backend/api` | 82,82% statements, 74,83% branches, 81,53% functions và 85,22% lines                                                                                         |
| Playwright             | 6 ca đạt gồm thanh toán guest và tra cứu, thanh toán khi đăng nhập, giao dịch thất bại, CRUD admin, bố cục ở 360, 768, 1280 px và đổi vai trò qua trang demo |
| Kiểm tra dependencies  | `npm audit --audit-level=high` báo 0 lỗ hổng                                                                                                                 |
| OpenAPI                | Sinh từ Zod và lint thành công. Redocly báo thiếu thông tin giấy phép ở metadata của dự án                                                                   |

## Bảo mật và tính nhất quán

- Supertest xác nhận khách thường bị chặn ở API quản trị, truy cập checkout của người khác trả 404 và API xử lý yêu cầu từ origin ngoài danh sách với 403.
- Webhook sai chữ ký và quá 5 phút trả 401. Gửi lại webhook hợp lệ trả 204, giữ một biên nhận và một lần xác nhận đặt chỗ.
- Payment từ chối API key sai, token sai audience hoặc sai scope. Unit test kiểm tra thêm issuer và thời hạn token.
- PostgreSQL từ chối kết nối tới `cinema_payment` từ tài khoản của `api`.
- Gửi đồng thời cho cùng lượt giữ ghế chỉ có một checkout được thanh toán. Cùng một mã giao dịch chỉ tạo một bản ghi outbox. Thanh toán thất bại giải phóng ghế.
- Guest tra cứu thấy email đã che. Playwright kiểm tra mỗi mã đặt chỗ nhận đúng một email có tệp QR trong Mailpit.

Workflow CI lưu coverage và ảnh Playwright trong artifact `checkout-verification`. Ảnh cục bộ nằm trong `e2e/test-results`. Xem [ERD payment](../backend/payment/README.md) và [hợp đồng tích hợp](../backend/api/src/modules/README.md).
