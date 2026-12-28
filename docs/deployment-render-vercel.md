# Triển khai trên Render và Vercel

## Kiến trúc

Vercel phục vụ giao diện Vite và chuyển tiếp `/api/*` đến Render. Render chạy API, payment và notification trong cùng một web service. Ba dịch vụ dùng ba schema riêng trong một PostgreSQL. Trang chia sẻ `/share/movies/:slug` được Render dựng HTML phía máy chủ qua proxy của Vercel.

## Các bước

1. Tạo Vercel project từ repository và chọn nhánh triển khai. Giữ Root Directory ở thư mục gốc. Cấu hình build và output được đọc từ `vercel.json`. Ghi lại URL HTTPS chính thức của project.
2. Trong Render, tạo Blueprint từ cùng repository và nhánh. Chọn workspace phù hợp. Nhập URL HTTPS của Vercel vào `FRONTEND_URL`. Blueprint tạo web service và PostgreSQL Free, đồng thời sinh các khóa bí mật. Nếu workspace đã có PostgreSQL Free, cần dùng cơ sở dữ liệu hiện có hoặc chọn phương án phù hợp với giới hạn của Render.
3. Sau khi Render triển khai thành công, cập nhật URL HTTPS của web service trong các rewrite của `vercel.json` nếu URL thay đổi. Redeploy Vercel để áp dụng.
4. Kiểm tra `/api/v1/movies`, trang chủ, trang chi tiết phim và `/share/movies/:slug` trên Vercel. Kiểm tra `/readyz` trên Render.

## Lưu ý

- Render Free có thể ngủ khi không hoạt động. PostgreSQL Free hết hạn sau 30 ngày và chỉ có một cơ sở dữ liệu Free cho mỗi workspace. Kiểm tra giới hạn hiện hành tại https://render.com/docs/free.
- `SEED_CATALOG=true` thêm dữ liệu danh mục và suất chiếu mẫu khi khởi động. Sau lần đầu có thể đặt thành `false` để tránh cập nhật lại dữ liệu mẫu khi triển khai.
- `PAYMENT_DEMO` được bật cho môi trường trình diễn. Không xử lý thanh toán thật.
- Chức năng xác thực email và gửi vé cần SMTP hợp lệ. Render Free chặn cổng SMTP 25, 465 và 587. Chưa cấu hình SMTP thì gửi email sẽ thất bại. Có thể cấu hình các biến `SMTP_HOST`, `SMTP_PORT`, `SMTP_FROM`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD` khi có máy chủ SMTP hỗ trợ cổng được phép.
- Không đưa khóa bí mật hoặc URL kết nối PostgreSQL vào Git.

## Gửi email qua HTTPS trên Render Free

Render Free chặn các cổng SMTP 25, 465 và 587. Gmail SMTP không hỗ trợ cổng 2525 theo cấu hình chính thức. Ứng dụng hỗ trợ Resend qua HTTPS khi đặt hai biến sau trên web service Render.

- `RESEND_API_KEY` là API key có quyền gửi email của Resend.
- `RESEND_FROM` là địa chỉ gửi thuộc domain đã xác minh trong Resend.

Để thử với tài khoản Resend, có thể dùng `onboarding@resend.dev`. Địa chỉ này chỉ gửi được đến email của chủ tài khoản Resend. Muốn gửi cho khách hàng bất kỳ, hãy xác minh domain và dùng địa chỉ trên domain đó.

Sau khi lưu và deploy, đăng ký bằng email nhận phù hợp. Không đưa API key vào Git hoặc biến `VITE_*`.
