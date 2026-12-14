# Module Users (`backend/api/src/modules/users`)

## Chức năng
- Quản lý người dùng dành riêng cho vai trò `admin` (`authenticate` + `authorize('admin')` + `noStore`).
- Liệt kê người dùng có phân trang (`pageSize <= 100`), tìm kiếm `q`, lọc `role`/`isActive`/`cinemaId` và sắp xếp theo allow-list (`createdAt`, `fullName`, `email`, `role`).
- Tạo tài khoản `staff`, `manager`, `admin` (bắt buộc gắn `cinemaId` cho `staff` và `manager`).
- Cập nhật vai trò, cụm rạp, khóa/mở khóa tài khoản; tự động thu hồi toàn bộ `refresh_tokens` trong transaction khi khóa tài khoản hoặc đổi quyền/rạp.
- Ngăn quản trị viên tự khóa hoặc tự hạ quyền chính mình.

## Endpoints
- `GET /api/v1/users`
- `POST /api/v1/users`
- `GET /api/v1/users/:id`
- `PATCH /api/v1/users/:id`

## Bảng dữ liệu
- `users`, `refresh_tokens`

## Cách kiểm thử
```bash
npm test --workspace=@cinema/api -- tests/integration/users.test.js tests/integration/security.test.js
```
