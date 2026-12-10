# Hệ thống Đặt Vé Xem Phim (Cinema Ticket Booking)

Khung dự án monorepo cho đồ án môn học xây dựng hệ thống đặt vé xem phim.

## Cấu trúc thư mục

```text
cinema-ticket-booking/
├── .github/workflows/ci.yml
├── docs/
│   ├── openapi.yaml
│   └── db-schema.md
├── frontend/                  # Vite + React (JS) + React Router
│   └── src/
│       ├── features/
│       ├── shared/
│       ├── routes/
│       └── layouts/
├── backend/
│   ├── core/                  # Express service (port 4000)
│   │   └── src/
│   │       ├── modules/
│   │       ├── middlewares/
│   │       ├── config/
│   │       ├── db/
│   │       └── utils/
│   ├── payment/               # Express service (port 4001)
│   └── notification/          # Express service (port 4002)
└── docker-compose.yml
```

## Cách chạy dự án

### Chạy bằng Docker Compose
```bash
docker compose up --build
```
- Frontend: `http://localhost:5173`
- Core: `http://localhost:4000/health`
- Payment: `http://localhost:4001/health`
- Notification: `http://localhost:4002/health`

### Chạy trực tiếp (không dùng Docker)
```bash
cd backend/core && npm install && npm run dev
cd backend/payment && npm install && npm run dev
cd backend/notification && npm install && npm run dev
cd frontend && npm install && npm run dev
```

## Quy tắc Git
- Đặt tên nhánh: `feature/<tên-tính-năng>`
- Quy ước commit: `feat:`, `fix:`, `docs:`, `chore:`
- Quy tắc bảo vệ nhánh: **Không push trực tiếp lên nhánh `main`**, luôn tạo Pull Request và cần ít nhất 1 review trước khi merge.
