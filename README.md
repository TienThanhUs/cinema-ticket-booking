# Hệ thống Đặt Vé Xem Phim (Cinema Ticket Booking)

Khung dự án monorepo (npm workspaces) cho hệ thống đặt vé xem phim.

## Cấu trúc thư mục

```text
cinema-ticket-booking/
├── .github/workflows/ci.yml
├── docker/postgres/init.sql
├── docs/
│   ├── README.md
│   └── openapi.yaml
├── e2e/                      # Playwright config
├── frontend/                 # React 19 + Vite + React Router 8 + Tailwind 4 + shadcn/ui
├── backend/
│   ├── api/                  # Express 5 + Knex + PostgreSQL 17 (port 4000)
│   ├── payment/              # Express 5 + Knex + PostgreSQL 17 (port 4001)
│   └── notification/         # Express 5 + Knex + PostgreSQL 17 (port 4002)
├── shared/                   # Zod schemas & formatters dùng chung (FE & BE)
└── docker-compose.yml
```

## Cách chạy dự án

### Chạy bằng Docker Compose

```bash
docker compose up --build -d --wait
```

- Frontend: `http://localhost:5173`
- API: `http://localhost:4000/health` (Swagger UI: `/docs`)
- Payment và notification dùng mạng nội bộ Compose, với endpoint `/readyz`.
- Mailpit UI: `http://localhost:8025`

Compose cục bộ tạo khóa, bí mật và tài khoản DB riêng, rồi chạy migration và seed bắp nước.
Nếu dùng volume PostgreSQL của bản khung cũ, đặt `POSTGRES_PASSWORD` bằng mật khẩu cũ để bước cấp quyền có thể kết nối.
Khi triển khai HTTPS, đặt `SECURE_COOKIES=true` và cấu hình origin của SPA, khóa riêng theo môi trường cùng URL các dịch vụ nội bộ.

### Kiểm thử phần checkout

```bash
docker compose -f docker-compose.yml -f docker-compose.checkout-test.yml up --build -d --wait
npm ci
npx playwright install chromium
npm run test:e2e --workspace=@cinema/e2e
```

Overlay cung cấp lượt giữ ghế, phiên đăng nhập và vé có mã QR qua Mailpit bằng fixture.
Sau khi Docker khởi động, mở `http://localhost:5173/demo/checkout` để thử guest, tài khoản mẫu hoặc quản trị bắp nước trực tiếp trên trình duyệt.
Mở `http://localhost:8025` để xem email và tệp QR của giao dịch thành công.
Bản Compose mặc định bỏ qua overlay và trang demo.
Tích hợp các module nghiệp vụ thật theo [hợp đồng checkout](backend/api/src/modules/README.md) trước khi triển khai luồng của nhóm.

### Chạy trực tiếp (không dùng Docker)

```bash
npm install
npm run dev --workspace=@cinema/api
npm run dev --workspace=@cinema/payment
npm run dev --workspace=@cinema/notification
npm run dev --workspace=@cinema/frontend
```

## Quy tắc Git

- Đặt tên nhánh: `feature/<tên-tính-năng>`
- Quy ước commit: `feat:`, `fix:`, `docs:`, `chore:`
- Quy tắc bảo vệ nhánh: **Không push trực tiếp lên nhánh `main`**, luôn tạo Pull Request với ít nhất 1 review.
