# Module Auth (`backend/api/src/modules/auth`)

## Chức năng
- Đăng ký tài khoản khách hàng, xác thực email, đăng nhập, đăng xuất.
- Cấp Access Token JWT (`jose`, thuật toán `HS256`, hạn 15 phút, kiểm tra `iss`/`aud`/`exp`, chặn `alg: none`).
- Refresh Token xoay vòng (rotation) lưu dạng băm SHA-256 trong CSDL, gửi qua cookie `HttpOnly`, `Secure`, `SameSite=Strict`, `Path=/api/v1/auth`.
- Phát hiện dùng lại refresh token (reuse detection) → thu hồi toàn bộ họ token (`family_id`).
- Chống CSRF trên `/refresh` và `/logout` bằng kiểm tra header `Origin`.
- Quên mật khẩu, đặt lại mật khẩu, đổi mật khẩu (tự động thu hồi toàn bộ phiên cũ) và quản lý hồ sơ cá nhân.

## Endpoints
- `POST /api/v1/auth/register`
- `POST /api/v1/auth/verify-email`
- `POST /api/v1/auth/resend-verification` (rate limited)
- `POST /api/v1/auth/login` (rate limited)
- `POST /api/v1/auth/refresh` (kiểm tra `Origin`)
- `POST /api/v1/auth/logout` (kiểm tra `Origin`)
- `POST /api/v1/auth/forgot-password` (rate limited)
- `POST /api/v1/auth/reset-password`
- `GET /api/v1/auth/me` (Bearer JWT)
- `PATCH /api/v1/auth/me` (Bearer JWT)
- `POST /api/v1/auth/change-password` (Bearer JWT)

## Bảng dữ liệu & Migration
- Migration: `backend/api/migrations/202612140002_auth_users.js`
- Seed 4 tài khoản demo (`admin@cinema.vn`, `manager@cinema.vn`, `staff@cinema.vn`, `customer@cinema.vn`, mật khẩu `Password123`): `backend/api/seeds/03_auth_users.js`
- `users`: `id`, `email`, `password_hash`, `full_name`, `phone`, `role`, `cinema_id`, `email_verified_at`, `is_active`, `created_at`, `updated_at`
- `refresh_tokens`: `id`, `user_id`, `family_id`, `token_hash`, `expires_at`, `revoked_at`, `replaced_by_id`, `created_at`
- `auth_tokens`: `id`, `user_id`, `type`, `token_hash`, `expires_at`, `used_at`, `created_at`

```bash
npm run migrate --workspace=@cinema/api
npm run seed --workspace=@cinema/api
```

## Cách kiểm thử
```bash
npm test --workspace=@cinema/api -- tests/unit/jwt.test.js tests/unit/tokens.test.js tests/integration/auth.test.js
```
