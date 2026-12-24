# Module Assistant (`assistant`)

Trợ lý AI gợi ý phim và suất chiếu dựa trên dữ liệu thật từ PostgreSQL (`movies`, `cinemas`, `showtimes`, `pricing_rules`) kết hợp Gemini API (`gemini-3.5-flash-lite`).

## Endpoint
- `POST /api/v1/assistant/chat`: Nhận `{ message }`, trả về `{ data: { reply, suggestions, mode } }` (giới hạn tốc độ 20 lần/phút/IP).

## Biến môi trường
- `GEMINI_API_KEY`: Khóa API Gemini (chỉ lưu ở backend, không dùng `VITE_*`). Nếu chưa cấu hình hoặc Gemini lỗi, hệ thống tự động dùng chế độ lọc từ khóa nội bộ (`mode: "fallback"`).
- `GEMINI_MODEL`: Mặc định `gemini-3.5-flash-lite`.

## Kiểm thử
- `npm test --workspace=@cinema/api -- tests/integration/assistant.test.js`
