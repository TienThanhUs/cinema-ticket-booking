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
docker compose up --build
```
- Frontend: `http://localhost:5173`
- API: `http://localhost:4000/health` (Swagger UI: `/docs`)
- Payment: `http://localhost:4001/health`
- Notification: `http://localhost:4002/health`
- Mailpit UI: `http://localhost:8025`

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
