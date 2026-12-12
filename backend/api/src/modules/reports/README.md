# Module Reports (`backend/api/src/modules/reports`)

## Chức năng
- Thống kê doanh thu, số vé bán, số đơn đặt chỗ và tỉ lệ lấp đầy theo thời gian (`day`/`week`/`month`), theo phim và theo cụm rạp.
- Bảo vệ bằng `authenticate`, `authorize('admin', 'manager')` và `scopeToCinema`: `manager` tự động bị giới hạn trong cụm rạp của mình và nhận `403` nếu truy vấn cụm rạp khác.
- Tự động truy vấn CSDL thật (`bookings`, `showtimes`, `movies`, `cinemas`, `rooms`) khi migration của Phần 4 sẵn sàng; fallback an toàn sang dữ liệu mẫu theo đúng contract khi bảng chưa được tạo.

## Endpoints
- `GET /api/v1/reports/overview`
- `GET /api/v1/reports/revenue`
- `GET /api/v1/reports/occupancy`

## Cách kiểm thử
```bash
npm test --workspace=@cinema/api -- tests/integration/reports.test.js
```
