# AGENT_RULES.md — Bộ Quy tắc & Chuẩn Phát triển Hệ thống

> Tài liệu này là **chuẩn bắt buộc** dành cho AI Agent khi sinh mã nguồn, thiết kế kiến trúc, viết kiểm thử và triển khai dự án (hệ thống đặt vé xem phim / web application). Mọi quyết định kỹ thuật phải tuân thủ nghiêm ngặt các quy tắc dưới đây.

---

## 0. Phạm vi & Yêu cầu Nghiệp vụ (Project Scope)

- **Bài toán & Quy mô**: Nền tảng đặt vé xem phim trực tuyến cho chuỗi rạp tại Việt Nam ("Cinema Ticket Booking System"), quy mô nhóm 4–5 sinh viên (~160 giờ). Hệ thống gồm 1 SPA React và 3 dịch vụ Express (`api`, `payment`, `notification`) giao tiếp qua RESTful API có đặc tả OpenAPI, chạy được bằng `docker compose up` và triển khai lên cloud với URL công khai.
- **Chức năng bắt buộc (Core Scope)**:
  1. **Tìm kiếm phim & suất chiếu**: Gợi ý tự động (autocomplete), lọc theo rạp, ngày, định dạng (`2D`, `3D`, `IMAX`), khung giờ.
  2. **Chọn ghế trực quan**: Sơ đồ phòng chiếu với ghế `thường`, `VIP`, `đôi`; đồng bộ trạng thái ghế liên tục trong lúc chọn (polling).
  3. **Đặt vé trọn vẹn**: Chọn ghế, chọn bắp nước, nhập thông tin, thanh toán qua dịch vụ thanh toán giả lập (`payment`), nhận vé điện tử có mã QR qua email (`notification`), hủy vé theo chính sách.
  4. **Guest checkout & Tra cứu vé**: Đặt vé không cần tài khoản và tra cứu vé bằng mã đặt chỗ.
  5. **Quản trị & Phân quyền (RBAC)**:
     - **Admin**: Quản lý cụm rạp, phòng chiếu, phim, suất chiếu, bảng giá, đặt chỗ, người dùng.
     - **Quản lý rạp**: Vận hành cụm rạp của mình.
     - **Nhân viên soát vé**: Check-in khán giả.
  6. **Thống kê**: Doanh thu, số vé bán, tỉ lệ lấp đầy theo phim, theo rạp và theo thời gian.
- **Nhóm mở rộng (Out of Scope — không tự ý triển khai nếu không được yêu cầu)**: Cập nhật ghế thời gian thực bằng WebSocket, cổng thanh toán thật, trợ lý ảo dùng LLM, đăng nhập Google.

---

## 1. Tech Stack & Ràng buộc Kiến trúc Tổng thể

### 1.1. Danh mục công nghệ bắt buộc
| Thành phần | Công nghệ chuẩn | Ghi chú triển khai |
| :--- | :--- | :--- |
| **Frontend** | React 19, Vite, JavaScript (ES2023, JSX) | Có thể dùng TypeScript nếu toàn nhóm thống nhất. SPA render phía client. |
| **Routing & Data** | React Router 8 (Data Router), TanStack Query 5 | Dùng Route object, `loader`, `action`, nested routes; cache & đồng bộ server state. |
| **UI & Styling** | HTML5, CSS3 (Flexbox, Grid), Tailwind CSS 4, `shadcn/ui`, Recharts | Component `shadcn/ui` copy vào mã nguồn (`src/components/ui`) và tùy biến qua CSS variables. |
| **Forms & Validation** | `react-hook-form`, `zod` (v4), `@hookform/resolvers` | Dùng chung schema Zod giữa Frontend và Backend. |
| **Backend** | Node.js 22 LTS+, Express.js 5 | Bắt buộc dùng ES Module (`"type": "module"`). |
| **Database** | PostgreSQL 17, Knex 3 | Query builder, migrations (`up`/`down`), seeds. |
| **API Docs & Contract** | `zod` 4, `zod-to-openapi`, `swagger-ui-express`, Redocly CLI | Sinh đặc tả **OpenAPI 3.1** tự động từ Zod schema. |
| **Auth & Security** | `bcrypt` (hoặc `argon2`), `jose` (JWT), `cookie-parser`, `helmet`, `cors`, `express-rate-limit` | Chi tiết tại Mục 3. |
| **Logging** | `pino`, `pino-http` | Log JSON có cấu trúc, kèm mã `requestId` xuyên suốt. |
| **Email & Vé điện tử** | `nodemailer`, `qrcode`, Mailpit | Dùng Mailpit làm hộp thư giả lập khi dev/demo. |
| **Testing** | Vitest, Supertest, React Testing Library, Playwright | Chạy tự động trên CI cho mỗi Pull Request. |
| **Deployment** | Git/GitHub, Docker, Docker Compose, GitHub Actions, Vercel / Render / DigitalOcean | Đóng gói container chuẩn production. |

### 1.2. Ràng buộc kiến trúc cốt lõi
- **Kiến trúc tách biệt (SPA + REST API)**: Giao diện chính là **Client-side SPA React**; **KHÔNG** dùng framework full-stack (Next.js, React Router framework mode). SSR chỉ được dùng cho các trang chia sẻ công khai (nếu có).
- **Giao tiếp qua API**: Mọi dữ liệu trao đổi qua REST API JSON phải khớp với đặc tả OpenAPI 3.1. SPA tuyệt đối không truy cập CSDL trực tiếp; mỗi dịch vụ chỉ đọc/ghi CSDL của chính nó.
- **Quy ước đặt tên & Ngôn ngữ**:
  - **Tiếng Anh** cho toàn bộ: mã nguồn, tên file/thư mục, tên bảng, tên cột CSDL, endpoint API, trường JSON (`camelCase` cho JSON/JS, `snake_case` cho CSDL PostgreSQL).
  - **Tiếng Việt có dấu** cho toàn bộ giao diện người dùng (UI), thông báo lỗi, email, nội dung hiển thị.
- **Định dạng Địa phương hóa (`Intl`)**:
  - Múi giờ chuẩn: `Asia/Ho_Chi_Minh`.
  - Tiền tệ: Đồng Việt Nam (`VND`), lưu trữ dưới dạng số nguyên trong CSDL, hiển thị qua `Intl.NumberFormat('vi-VN')` (ví dụ: `95.000 ₫`).
  - Ngày giờ: Hiển thị thống nhất qua `Intl.DateTimeFormat('vi-VN')` (ví dụ: ngày `20/12/2026`, giờ `19:30`).
- **Quản lý Bí mật (Secrets)**:
  - Tuyệt đối không hardcode mật khẩu DB, khóa ký JWT, API key, SMTP password trong mã nguồn.
  - Commit file `.env.example`, thêm `.env` vào `.gitignore`.
  - **Cảnh báo `VITE_*`**: Mọi biến môi trường bắt đầu bằng `VITE_` sẽ được nhúng công khai vào bundle client -> **tuyệt đối không lưu bí mật ở biến `VITE_*`**.

---

## 2. Quy tắc Phát triển Frontend (React 19, UI/UX & Hiệu năng)

### 2.1. Thiết kế Thị giác, Bố cục & Khả năng sử dụng (UX/A11y)
- **Nguyên lý thị giác**:
  - Phân cấp thị giác rõ ràng (tiêu đề, nút hành động chính Primary CTA nổi bật hơn Secondary CTA).
  - Nhất quán toàn hệ thống: dùng chung 1 bộ `shadcn/ui`, 1 thang khoảng cách (spacing), màu sắc theo quy tắc **60–30–10** (60% nền trung tính, 30% màu thương hiệu/khu vực, 10% màu nhấn CTA).
  - Không chỉ dùng màu sắc để báo trạng thái; luôn kèm icon hoặc nhãn văn bản.
- **Phản hồi & Phòng tránh lỗi**:
  - Mọi thao tác bất đồng bộ phải thể hiện đủ 4 trạng thái: `Loading` (skeleton/spinner), `Success` (toast/cập nhật UI), `Empty` (thông báo trống rõ ràng), `Error` (thông báo lỗi thân thiện).
  - Bắt buộc có hộp thoại xác nhận (Confirmation Dialog) trước các thao tác nguy hiểm/không hoàn tác được (hủy vé, xóa dữ liệu).
- **Responsive & Mobile-First**:
  - Thiết kế **Mobile-First**; mọi trang dành cho khách hàng phải hiển thị chuẩn ở các mốc **360px, 768px, 1280px**. Trang quản trị (Admin/Manager) dùng tốt từ kích thước máy tính bảng (`768px`) trở lên.
  - Touch target trên thiết bị cảm ứng tối thiểu **44×44px**.
- **Accessibility (Chuẩn WCAG AA)**:
  - Sử dụng Semantic HTML5 (`<header>`, `<nav>`, `<main>`, `<section>`, `<article>`, `<footer>`, `<button>`, `<a>`).
  - Mọi ô nhập liệu phải có `<label htmlFor="...">` liên kết rõ ràng, thông báo lỗi đặt ngay cạnh trường nhập (`aria-invalid`, `aria-describedby`, `role="alert"`).
  - Mọi ảnh nội dung phải có thuộc tính `alt` mô tả ý nghĩa (ảnh trang trí dùng `alt=""`).
  - Các chức năng chính phải thao tác hoàn toàn được bằng bàn phím với vòng focus rõ ràng.

### 2.2. Kỹ thuật React 19, State & Forms
- **Component thuần khiết (Pure) & Render**:
  - Giữ component pure trong render phase; không mutate props/state; luôn dùng `key` duy nhất, ổn định (tránh index) khi render danh sách.
  - Ưu tiên **Composition** (`children`, slot props) và tách biệt Presentational vs. Container components.
  - Chỉ dùng `useEffect` để đồng bộ với hệ thống bên ngoài (DOM API, subscription, timer) và luôn có hàm cleanup (`AbortController`, `clearInterval`). Không dùng `useEffect` để fetch dữ liệu nếu đã dùng **TanStack Query** hoặc **React Router `loader`**.
- **Quản lý State**:
  - Server state (danh sách phim, suất chiếu, trạng thái ghế, vé): quản lý qua **TanStack Query 5** (`staleTime`, cache invalidation hợp lý để tránh gọi lại API thừa).
  - Client state cục bộ: `useState` / `useReducer` (reducer phải là hàm thuần khiết).
  - Context: Tách riêng `StateContext` và `DispatchContext`, memoize `value` để tránh re-render thừa.
- **Forms & Validation**:
  - Dùng `react-hook-form` + `zodResolver(schema)` + thuộc tính `noValidate` trên thẻ `<form>`.
  - Hiển thị lỗi validation phía client lẫn lỗi trả về từ server (`setError("root.server", ...)`).

### 2.3. Tối ưu Hiệu năng Frontend
- **Code Splitting**: Tách bundle theo route bằng `React.lazy()` + `<Suspense>`.
- **Ngân sách kích thước**: Bundle tải ban đầu (initial load) **$\le 250\text{ KB}$ (gzip)**.
- **Hình ảnh**: Ảnh poster phim và danh sách dài bắt buộc dùng `loading="lazy"` và khai báo kích thước/tỷ lệ cố định (`aspect-ratio` hoặc `width`/`height`) để chống xô lệch bố cục (CLS).
- **Mục tiêu Lighthouse**: Điểm **Lighthouse Performance** của trang chủ trên desktop đạt **từ 80 trở lên**.

---

## 3. Quy tắc Phát triển Backend (Node.js 22, Express 5 & PostgreSQL 17)

### 3.1. Kiến trúc Phân tầng & Vận hành
- **Tách biệt `app` và `server`**: Tách file khởi tạo Express `app` (middleware, routes) khỏi file `server.js` (lắng nghe port, graceful shutdown) để Supertest có thể import trực tiếp `app` mà không mở port mạng.
- **Phân tầng rõ ràng**:
  - `Routes`: Định nghĩa URL, gắn middleware (`authenticate`, `authorize`, `validate`, `rateLimit`).
  - `Controllers` (Mỏng): Parse dữ liệu từ `req`, gọi `Service`, trả HTTP status + JSON. Không viết SQL trong Controller.
  - `Services`: Xử lý logic nghiệp vụ, điều phối nhiều model, quản lý transaction, gọi dịch vụ ngoài.
  - `Models / Repositories`: Chứa truy vấn Knex, ánh xạ dữ liệu, không phụ thuộc `req`/`res`.
- **Kiểm chứng cấu hình khi khởi động (Fail-Fast)**: Dùng Zod validate toàn bộ `process.env` ngay lúc khởi động ứng dụng; nếu thiếu hoặc sai định dạng biến môi trường, in lỗi rõ ràng và thoát tiến trình (`process.exit(1)`).
- **Thứ tự Middleware chuẩn**:
  `helmet` $\rightarrow$ `cors` $\rightarrow$ `compression` $\rightarrow$ `pino-http` (gắn `X-Request-Id`) $\rightarrow$ body parser (giới hạn kích thước payload, vd `100kb`) $\rightarrow$ `cookie-parser` $\rightarrow$ routes $\rightarrow$ 404 handler $\rightarrow$ `errorHandler` tập trung.
- **Ghi nhật ký (Logging)**: Dùng `pino` + `pino-http` xuất log JSON có `requestId` xuyên suốt các dịch vụ; cấu hình `redact` để che tuyệt đối `password`, `token`, `authorization`, `cookie`.
- **Health Check & Graceful Shutdown**:
  - Cung cấp endpoint `/healthz` (liveness) và `/readyz` (readiness kiểm tra kết nối PostgreSQL `SELECT 1`).
  - Lắng nghe `SIGTERM`/`SIGINT` để đóng HTTP server, hoàn tất request đang xử lý và đóng pool kết nối Knex (`db.destroy()`) an toàn.

### 3.2. Thiết kế REST API, Phân trang & OpenAPI
- **Chuẩn hóa Response & Lỗi**:
  - Trả về JSON nhất quán (`{ data }`, `{ data, meta }`). Lỗi API tuân thủ chuẩn **RFC 9457 (`application/problem+json`)**, ẩn toàn bộ stack trace và chi tiết lỗi SQL ở môi trường production.
  - Luôn dùng `return res.status(...).json(...)` để tránh lỗi gửi trùng header.
- **Phân trang, Lọc & Sắp xếp**:
  - Mọi API danh sách đều phải phân trang; validate query params bằng Zod (`z.coerce`), ép giới hạn **`pageSize <= 100`**.
  - Cột sắp xếp (`sort`) bắt buộc phải kiểm tra qua **allow-list** trước khi truyền vào Knex `.orderBy()`.
- **Đồng bộ OpenAPI 3.1**: Mọi endpoint, request body, query params và response schema phải được định nghĩa bằng Zod và sinh tự động ra đặc tả OpenAPI 3.1 (Swagger UI / Redoc). Mỗi dịch vụ/module phải có file `README.md` ngắn mô tả chức năng, endpoint, bảng dữ liệu và cách kiểm thử.

### 3.3. Cơ sở dữ liệu PostgreSQL 17 & Hiệu năng
- **An toàn & Toàn vẹn**:
  - 100% truy vấn dùng Knex parameterized queries; không bao giờ nối chuỗi input người dùng.
  - Ràng buộc dữ liệu ở mức CSDL (`NOT NULL`, `UNIQUE`, `CHECK`, `FOREIGN KEY`).
  - Dùng `db.transaction(async (trx) => { ... })` và khóa dòng `.forUpdate()` cho các nghiệp vụ tranh chấp đồng thời (giữ ghế, đặt vé, trừ tồn kho).
  - Ánh xạ mã lỗi PostgreSQL sang HTTP status chuẩn (`23505` $\rightarrow$ `409 Conflict`, `23503` $\rightarrow$ `409`, `23514`/`23502` $\rightarrow$ `422`).
- **Tối ưu Hiệu năng DB & API**:
  - Đánh chỉ mục (Index) đầy đủ cho các cột dùng để lọc (`WHERE`), sắp xếp (`ORDER BY`) và nối bảng (`JOIN` / khóa ngoại).
  - Tuyệt đối tránh lỗi truy vấn **N+1** (dùng `JOIN` hoặc batch query `WHERE id IN (...)`).
  - Sử dụng connection pool của Knex và nén response (`compression`).
  - Mục tiêu tốc độ phản hồi với dữ liệu mẫu: **API danh sách $< 200\text{ ms}$**, **API trạng thái ghế $< 100\text{ ms}$**.

---

## 4. Quy tắc Bảo mật Bắt buộc (Security Checklist)

Mọi lỗ hổng sau đây phải được xử lý triệt để trong mã nguồn và có test case kiểm chứng:

1. **Xác thực bằng JWT (`jose`)**:
   - **Access Token**: Thời hạn ngắn (**15 phút**), chỉ lưu trong bộ nhớ (memory) ở phía client (không lưu `localStorage`).
   - Khóa ký lấy từ biến môi trường (độ dài **$\ge 32\text{ byte}$**).
   - Khi verify bắt buộc kiểm tra chữ ký, `iss` (issuer), `aud` (audience), `exp` và danh sách thuật toán cho phép (chặn `alg: none`).
2. **Refresh Token & Rotation**:
   - Sinh chuỗi ngẫu nhiên an toàn, **chỉ lưu dạng băm (`token_hash`)** trong CSDL.
   - Gửi qua cookie với cờ: `HttpOnly`, `Secure`, `SameSite=Strict`, giới hạn `Path` (ví dụ `/api/v1/auth`).
   - Áp dụng **Token Rotation**: mỗi lần làm mới cấp token mới và vô hiệu hóa token cũ. Nếu phát hiện token cũ bị dùng lại (reuse detection) $\rightarrow$ **thu hồi toàn bộ họ token (token family)** và buộc đăng xuất.
   - Thu hồi token ngay khi người dùng đăng xuất, đổi mật khẩu hoặc bị khóa tài khoản.
3. **Phân quyền (RBAC) & Chống IDOR**:
   - Gắn middleware `authorize(...)` và `scopeToCinema` (với quản lý rạp) trên mọi endpoint cần bảo vệ ở server (không chỉ ẩn nút ở UI).
   - Truy vấn tài nguyên cá nhân (đơn đặt chỗ, vé) phải kiểm tra quyền sở hữu (`user_id`); trả về **`404 Not Found`** nếu truy cập tài nguyên của người khác để tránh rò rỉ sự tồn tại dữ liệu.
4. **Chống Injection & XSS**:
   - Validate 100% input đầu vào (body, query, params) bằng Zod.
   - Không dùng `dangerouslySetInnerHTML` với dữ liệu người dùng; escape dữ liệu trong trang SSR và nội dung email HTML.
5. **Chống CSRF & Cấu hình CORS**:
   - Các endpoint sử dụng cookie (`/auth/refresh`, `/auth/logout`) bắt buộc kiểm tra header `Origin`.
   - Cấu hình CORS chỉ cho phép danh sách `origin` định sẵn; tuyệt đối không đặt `origin: "*"` khi bật `credentials: true`.
6. **Chống Denial of Service (DoS) & Giữ ghế ảo**:
   - Áp dụng `express-rate-limit` toàn cục và siết chặt trên các route nhạy cảm (đăng nhập, quên mật khẩu, tra cứu, giữ ghế, soát vé).
   - Giới hạn kích thước request body (trả `413` nếu vượt ngưỡng) và `pageSize <= 100`.
   - Thiết lập `statement_timeout` trong PostgreSQL và timeout cho các lời gọi mạng giữa các dịch vụ.
   - Có cơ chế giới hạn số ghế giữ đồng thời và tự động giải phóng ghế giữ quá hạn (chống giữ ghế ảo).
7. **Bảo mật Server-to-Server & Webhook**:
   - So sánh API key bằng hàm an toàn thời gian (`crypto.timingSafeEqual`).
   - Webhook phải xác thực chữ ký **HMAC**, kiểm tra timestamp (từ chối nếu lệch **quá 5 phút**) và lưu mã sự kiện (`eventId`) để chống phát lại (replay attack).
   - Token giao tiếp nội bộ giữa các dịch vụ ký bằng **Ed25519**, có `aud`, `scope`, thời hạn ngắn (**60 giây**); mỗi môi trường dùng bí mật riêng.
8. **Kiểm soát Dữ liệu trả về & Header bảo mật**:
   - Dùng DTO / danh sách cột cho phép để lọc dữ liệu trả về; **tuyệt đối không trả `password_hash`, `token_hash`**; che bớt thông tin cá nhân (PII) trên trang tra cứu công khai.
   - Bật `helmet` (CSP, HSTS, `X-Content-Type-Options: nosniff`), HTTPS ở production, và đặt `Cache-Control: no-store` cho các API trả về dữ liệu cá nhân.
   - Rà soát log và thư mục `dist` khi build SPA để đảm bảo không rò rỉ chuỗi bí mật; chạy `npm audit` trong CI.

---

## 5. Quy tắc Kiểm thử (Testing) & CI/CD

Mọi Pull Request phải vượt qua toàn bộ bộ kiểm thử tự động trên GitHub Actions CI:

| Loại kiểm thử | Công cụ | Yêu cầu bắt buộc |
| :--- | :--- | :--- |
| **Unit Test** | Vitest | Kiểm thử các hàm thuần khiết (reducer, quy tắc chống ghế lẻ, tính giá vé, xác minh chữ ký webhook/JWT, Zod schemas). **Mỗi module $\ge 8$ test cases**. |
| **API Integration Test** | Vitest + Supertest | Chạy trên CSDL kiểm thử riêng. Mỗi endpoint chính phải có **ít nhất 1 case thành công** và **1 case lỗi** (`400`, `401`, `403`, `404`, `409` hoặc `422`). |
| **Component Test** | React Testing Library | Kiểm thử tối thiểu **2 component phức tạp**: Biểu mẫu (validation client + hiển thị lỗi server), `SeatMap`, hoặc `DataTable`. |
| **End-to-End (E2E)** | Playwright | Kiểm thử các luồng nghiệp vụ chính từ đầu đến cuối trên môi trường **Docker Compose**. |
| **Security Test** | Vitest / Supertest + `npm audit` | Kiểm thử các kịch bản tại Mục 4 (token `alg: none` $\rightarrow$ `401`, reuse refresh token $\rightarrow$ `401` + thu hồi họ token, IDOR $\rightarrow$ `404`, SQLi/XSS payload, rate limit $\rightarrow$ `429`, body lớn $\rightarrow$ `413`, webhook sai chữ ký/quá 5 phút $\rightarrow$ `401`). |

- **Độ bao phủ mã (Code Coverage)**: Thư mục `services/api` bắt buộc đạt **tối thiểu 60%** coverage.

---

## 6. Quy tắc Triển khai (Docker & Production)

- **Dockerfile Multi-stage**:
  - Copy `package*.json` trước để tận dụng Docker layer cache $\rightarrow$ chạy `npm ci --omit=dev` $\rightarrow$ copy mã nguồn.
  - Chạy ứng dụng bằng user không có quyền root (`USER node`).
  - Có file `.dockerignore` loại bỏ `node_modules`, `.env`, `.git`, thư mục `coverage` và `dist` cục bộ.
- **Docker Compose**:
  - Khai báo `healthcheck` cho PostgreSQL (`pg_isready`) và các dịch vụ backend (`/readyz`).
  - Sử dụng named volumes để lưu trữ bền vững dữ liệu PostgreSQL và file upload.
  - Chạy database migration như một bước tách biệt trước khi khởi chạy phiên bản API mới (`docker compose run --rm api npm run migrate`).