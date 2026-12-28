import './extend-zod.js';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  OpenAPIRegistry,
  OpenApiGeneratorV31,
  extendZodWithOpenApi,
} from '@asteasolutions/zod-to-openapi';
import YAML from 'yaml';
import { z } from 'zod';
import {
  changePasswordSchema,
  createUserSchema,
  forgotPasswordSchema,
  listUsersQuerySchema,
  loginSchema,
  registerSchema,
  reportsQuerySchema,
  resetPasswordSchema,
  updateProfileSchema,
  updateUserSchema,
  userDtoSchema,
  userIdParamSchema,
  verifyEmailSchema,
} from '@cinema/shared';

extendZodWithOpenApi(z);
const { registerCheckoutOpenApi } = await import('./checkout-openapi.js');
const { registerSeatBookingOpenApi } = await import('../modules/seat-booking/openapi.js');
const { registerMovieOpenApi } = await import('../modules/movies/openapi.js');
const { registerCinemaOpenApi } = await import('../modules/cinemas/openapi.js');
const { registerRoomOpenApi } = await import('../modules/rooms/openapi.js');
const { registerShowtimeOpenApi } = await import('../modules/showtimes/openapi.js');
const { registerPricingOpenApi } = await import('../modules/pricing/openapi.js');
const { registerAdminBookingsOpenApi } = await import('../modules/admin-bookings/openapi.js');
const { registerAssistantOpenApi } = await import('../modules/assistant/openapi.js');
const registry = new OpenAPIRegistry();
registerCheckoutOpenApi(registry);
registerSeatBookingOpenApi(registry);
registerMovieOpenApi(registry);
registerCinemaOpenApi(registry);
registerRoomOpenApi(registry);
registerShowtimeOpenApi(registry);
registerPricingOpenApi(registry);
registerAdminBookingsOpenApi(registry);
registerAssistantOpenApi(registry);

registry.registerComponent('securitySchemes', 'bearerAuth', {
  type: 'http',
  scheme: 'bearer',
  bearerFormat: 'JWT',
  description: 'Access token JWT (thời hạn 15 phút), gửi qua header Authorization: Bearer <token>.',
});

const problemDetailsSchema = z.object({
  type: z.string(),
  title: z.string(),
  status: z.number().int(),
  detail: z.string().optional(),
  code: z.string().optional(),
  instance: z.string().optional(),
  requestId: z.string().optional(),
  errors: z.record(z.string(), z.array(z.string())).optional(),
});

const messageResponseSchema = z.object({
  data: z.object({
    message: z.string(),
  }),
});

const authSessionResponseSchema = z.object({
  data: z.object({
    accessToken: z.string(),
    expiresIn: z.number().int(),
    user: userDtoSchema,
  }),
});

const userResponseSchema = z.object({
  data: userDtoSchema,
});

const usersListResponseSchema = z.object({
  data: z.array(userDtoSchema),
  meta: z.object({
    page: z.number().int(),
    pageSize: z.number().int(),
    total: z.number().int(),
    totalPages: z.number().int(),
  }),
});

const problemResponse = (description) => ({
  description,
  content: {
    'application/problem+json': {
      schema: problemDetailsSchema,
    },
  },
});

const bearerSecurity = [{ bearerAuth: [] }];

// Health endpoints
registry.registerPath({
  method: 'get',
  path: '/healthz',
  operationId: 'getHealthz',
  tags: ['System'],
  summary: 'Kiểm tra tiến trình dịch vụ (liveness)',
  security: [],
  responses: {
    200: {
      description: 'Dịch vụ đang hoạt động',
      content: {
        'application/json': {
          schema: z.object({ status: z.string(), service: z.string() }),
        },
      },
    },
  },
});

registry.registerPath({
  method: 'get',
  path: '/readyz',
  operationId: 'getReadyz',
  tags: ['System'],
  summary: 'Kiểm tra khả năng sẵn sàng kết nối CSDL (readiness)',
  security: [],
  responses: {
    200: {
      description: 'Dịch vụ sẵn sàng phục vụ',
      content: {
        'application/json': {
          schema: z.object({ status: z.string(), service: z.string() }),
        },
      },
    },
    503: problemResponse('Không thể kết nối CSDL'),
  },
});

// Auth endpoints
registry.registerPath({
  method: 'post',
  path: '/api/v1/auth/register',
  operationId: 'register',
  tags: ['Auth'],
  summary: 'Đăng ký tài khoản khách hàng mới',
  security: [],
  request: {
    body: {
      content: { 'application/json': { schema: registerSchema } },
    },
  },
  responses: {
    201: {
      description: 'Đăng ký thành công, gửi email xác thực',
      content: {
        'application/json': {
          schema: z.object({
            data: z.object({
              user: userDtoSchema,
              message: z.string(),
            }),
          }),
        },
      },
    },
    409: problemResponse('Email đã tồn tại'),
    422: problemResponse('Dữ liệu đầu vào không hợp lệ'),
  },
});

registry.registerPath({
  method: 'post',
  path: '/api/v1/auth/verify-email',
  operationId: 'verifyEmail',
  tags: ['Auth'],
  summary: 'Xác thực địa chỉ email bằng token',
  security: [],
  request: {
    body: {
      content: { 'application/json': { schema: verifyEmailSchema } },
    },
  },
  responses: {
    200: {
      description: 'Xác thực email thành công',
      content: { 'application/json': { schema: messageResponseSchema } },
    },
    400: problemResponse('Mã xác thực không hợp lệ hoặc đã hết hạn'),
  },
});

registry.registerPath({
  method: 'post',
  path: '/api/v1/auth/login',
  operationId: 'login',
  tags: ['Auth'],
  summary: 'Đăng nhập, nhận Access Token (JWT) và Refresh Token (HttpOnly cookie)',
  security: [],
  request: {
    body: {
      content: { 'application/json': { schema: loginSchema } },
    },
  },
  responses: {
    200: {
      description: 'Đăng nhập thành công',
      content: { 'application/json': { schema: authSessionResponseSchema } },
    },
    401: problemResponse('Sai email hoặc mật khẩu'),
    403: problemResponse('Tài khoản bị khóa hoặc chưa xác thực email'),
    429: problemResponse('Vượt quá giới hạn số lần thử đăng nhập'),
  },
});

registry.registerPath({
  method: 'post',
  path: '/api/v1/auth/refresh',
  operationId: 'refreshSession',
  tags: ['Auth'],
  summary: 'Làm mới Access Token và xoay vòng Refresh Token (chống reuse & CSRF Origin)',
  security: [],
  responses: {
    200: {
      description: 'Cấp cặp token mới thành công',
      content: { 'application/json': { schema: authSessionResponseSchema } },
    },
    401: problemResponse('Refresh token không hợp lệ, hết hạn hoặc bị sử dụng lại'),
    403: problemResponse('Header Origin không hợp lệ'),
  },
});

registry.registerPath({
  method: 'post',
  path: '/api/v1/auth/logout',
  operationId: 'logout',
  tags: ['Auth'],
  summary: 'Đăng xuất và thu hồi họ Refresh Token hiện tại',
  security: [],
  responses: {
    200: {
      description: 'Đăng xuất thành công',
      content: { 'application/json': { schema: messageResponseSchema } },
    },
    403: problemResponse('Header Origin không hợp lệ'),
  },
});

registry.registerPath({
  method: 'post',
  path: '/api/v1/auth/resend-verification',
  operationId: 'resendVerification',
  tags: ['Auth'],
  summary: 'Yêu cầu gửi lại email xác thực',
  security: [],
  request: { body: { content: { 'application/json': { schema: forgotPasswordSchema } } } },
  responses: {
    200: {
      description: 'Đã tiếp nhận yêu cầu',
      content: { 'application/json': { schema: messageResponseSchema } },
    },
    429: problemResponse('Quá nhiều yêu cầu'),
  },
});

registry.registerPath({
  method: 'post',
  path: '/api/v1/auth/forgot-password',
  operationId: 'forgotPassword',
  tags: ['Auth'],
  summary: 'Yêu cầu đặt lại mật khẩu qua email',
  security: [],
  request: {
    body: {
      content: { 'application/json': { schema: forgotPasswordSchema } },
    },
  },
  responses: {
    200: {
      description: 'Đã tiếp nhận yêu cầu đặt lại mật khẩu',
      content: { 'application/json': { schema: messageResponseSchema } },
    },
    429: problemResponse('Quá nhiều yêu cầu'),
  },
});

registry.registerPath({
  method: 'post',
  path: '/api/v1/auth/reset-password',
  operationId: 'resetPassword',
  tags: ['Auth'],
  summary: 'Đặt lại mật khẩu mới và thu hồi toàn bộ phiên đăng nhập cũ',
  security: [],
  request: {
    body: {
      content: { 'application/json': { schema: resetPasswordSchema } },
    },
  },
  responses: {
    200: {
      description: 'Đặt lại mật khẩu thành công',
      content: { 'application/json': { schema: messageResponseSchema } },
    },
    400: problemResponse('Mã đặt lại mật khẩu không hợp lệ hoặc đã hết hạn'),
  },
});

registry.registerPath({
  method: 'get',
  path: '/api/v1/auth/me',
  operationId: 'getMe',
  tags: ['Auth'],
  summary: 'Lấy thông tin hồ sơ người dùng đang đăng nhập',
  security: bearerSecurity,
  responses: {
    200: {
      description: 'Thông tin hồ sơ',
      content: { 'application/json': { schema: userResponseSchema } },
    },
    401: problemResponse('Chưa xác thực hoặc token hết hạn'),
  },
});

registry.registerPath({
  method: 'patch',
  path: '/api/v1/auth/me',
  operationId: 'updateMe',
  tags: ['Auth'],
  summary: 'Cập nhật họ tên và số điện thoại cá nhân',
  security: bearerSecurity,
  request: {
    body: {
      content: { 'application/json': { schema: updateProfileSchema } },
    },
  },
  responses: {
    200: {
      description: 'Cập nhật hồ sơ thành công',
      content: { 'application/json': { schema: userResponseSchema } },
    },
    401: problemResponse('Chưa xác thực'),
    422: problemResponse('Dữ liệu đầu vào không hợp lệ'),
  },
});

registry.registerPath({
  method: 'post',
  path: '/api/v1/auth/change-password',
  operationId: 'changePassword',
  tags: ['Auth'],
  summary: 'Đổi mật khẩu và thu hồi toàn bộ Refresh Token cũ',
  security: bearerSecurity,
  request: {
    body: {
      content: { 'application/json': { schema: changePasswordSchema } },
    },
  },
  responses: {
    200: {
      description: 'Đổi mật khẩu thành công',
      content: { 'application/json': { schema: messageResponseSchema } },
    },
    400: problemResponse('Mật khẩu hiện tại không đúng'),
    401: problemResponse('Chưa xác thực'),
  },
});

// Users management endpoints (Admin)
registry.registerPath({
  method: 'get',
  path: '/api/v1/users',
  operationId: 'listUsers',
  tags: ['Users'],
  summary: 'Danh sách người dùng có phân trang, tìm kiếm và lọc (Admin)',
  security: bearerSecurity,
  request: {
    query: listUsersQuerySchema,
  },
  responses: {
    200: {
      description: 'Danh sách người dùng',
      content: { 'application/json': { schema: usersListResponseSchema } },
    },
    401: problemResponse('Chưa xác thực'),
    403: problemResponse('Không có quyền quản trị viên'),
    422: problemResponse('Tham số truy vấn không hợp lệ'),
  },
});

registry.registerPath({
  method: 'post',
  path: '/api/v1/users',
  operationId: 'createUser',
  tags: ['Users'],
  summary: 'Tạo tài khoản nhân viên, quản lý rạp hoặc quản trị viên (Admin)',
  security: bearerSecurity,
  request: {
    body: {
      content: { 'application/json': { schema: createUserSchema } },
    },
  },
  responses: {
    201: {
      description: 'Tạo tài khoản thành công',
      content: { 'application/json': { schema: userResponseSchema } },
    },
    401: problemResponse('Chưa xác thực'),
    403: problemResponse('Không có quyền quản trị viên'),
    409: problemResponse('Email đã tồn tại'),
    422: problemResponse('Dữ liệu đầu vào không hợp lệ'),
  },
});

registry.registerPath({
  method: 'get',
  path: '/api/v1/users/{id}',
  operationId: 'getUserById',
  tags: ['Users'],
  summary: 'Xem chi tiết người dùng theo ID (Admin)',
  security: bearerSecurity,
  request: {
    params: userIdParamSchema,
  },
  responses: {
    200: {
      description: 'Chi tiết người dùng',
      content: { 'application/json': { schema: userResponseSchema } },
    },
    401: problemResponse('Chưa xác thực'),
    403: problemResponse('Không có quyền quản trị viên'),
    404: problemResponse('Không tìm thấy người dùng'),
  },
});

registry.registerPath({
  method: 'patch',
  path: '/api/v1/users/{id}',
  operationId: 'updateUser',
  tags: ['Users'],
  summary: 'Cập nhật vai trò, cụm rạp hoặc khóa/mở khóa tài khoản (Admin)',
  security: bearerSecurity,
  request: {
    params: userIdParamSchema,
    body: {
      content: { 'application/json': { schema: updateUserSchema } },
    },
  },
  responses: {
    200: {
      description: 'Cập nhật người dùng thành công',
      content: { 'application/json': { schema: userResponseSchema } },
    },
    400: problemResponse('Không thể tự khóa hoặc tự hạ quyền'),
    401: problemResponse('Chưa xác thực'),
    403: problemResponse('Không có quyền quản trị viên'),
    404: problemResponse('Không tìm thấy người dùng'),
    422: problemResponse('Dữ liệu đầu vào không hợp lệ'),
  },
});

// Reports endpoints (Admin & Manager)
registry.registerPath({
  method: 'get',
  path: '/api/v1/reports/overview',
  operationId: 'getReportsOverview',
  tags: ['Reports'],
  summary: 'Thống kê tổng quan doanh thu, vé bán, tỉ lệ lấp đầy (Admin/Manager)',
  security: bearerSecurity,
  request: {
    query: reportsQuerySchema,
  },
  responses: {
    200: {
      description: 'Dữ liệu tổng quan thống kê',
      content: {
        'application/json': {
          schema: z.object({
            data: z.object({
              totalRevenue: z.number(),
              totalTicketsSold: z.number().int(),
              totalBookings: z.number().int(),
              averageOccupancyRate: z.number(),
              activeShowtimes: z.number().int(),
              topMovies: z.array(z.record(z.string(), z.unknown())),
              topCinemas: z.array(z.record(z.string(), z.unknown())),
            }),
          }),
        },
      },
    },
    401: problemResponse('Chưa xác thực'),
    403: problemResponse('Không có quyền truy cập hoặc vượt phạm vi cụm rạp'),
    422: problemResponse('Tham số truy vấn không hợp lệ'),
  },
});

registry.registerPath({
  method: 'get',
  path: '/api/v1/reports/revenue',
  operationId: 'getRevenueReport',
  tags: ['Reports'],
  summary: 'Thống kê doanh thu theo thời gian, phim và cụm rạp (Admin/Manager)',
  security: bearerSecurity,
  request: {
    query: reportsQuerySchema,
  },
  responses: {
    200: {
      description: 'Chuỗi doanh thu theo thời gian và phân rã',
      content: {
        'application/json': {
          schema: z.object({
            data: z.object({
              series: z.array(z.record(z.string(), z.unknown())),
              byMovie: z.array(z.record(z.string(), z.unknown())),
              byCinema: z.array(z.record(z.string(), z.unknown())),
            }),
          }),
        },
      },
    },
    401: problemResponse('Chưa xác thực'),
    403: problemResponse('Không có quyền truy cập'),
    422: problemResponse('Tham số truy vấn không hợp lệ'),
  },
});

registry.registerPath({
  method: 'get',
  path: '/api/v1/reports/occupancy',
  operationId: 'getOccupancyReport',
  tags: ['Reports'],
  summary: 'Thống kê tỉ lệ lấp đầy theo cụm rạp và phim (Admin/Manager)',
  security: bearerSecurity,
  request: {
    query: reportsQuerySchema,
  },
  responses: {
    200: {
      description: 'Dữ liệu tỉ lệ lấp đầy',
      content: {
        'application/json': {
          schema: z.object({
            data: z.object({
              averageOccupancyRate: z.number(),
              byCinema: z.array(z.record(z.string(), z.unknown())),
              byMovie: z.array(z.record(z.string(), z.unknown())),
            }),
          }),
        },
      },
    },
    401: problemResponse('Chưa xác thực'),
    403: problemResponse('Không có quyền truy cập'),
    422: problemResponse('Tham số truy vấn không hợp lệ'),
  },
});

const generator = new OpenApiGeneratorV31(registry.definitions);
const document = generator.generateDocument({
  openapi: '3.1.0',
  info: {
    title: 'Cinema Ticket Booking API',
    version: '0.2.0',
    description:
      'Đặc tả OpenAPI 3.1 sinh tự động từ Zod schemas cho hệ thống đặt vé xem phim (Auth, Users, Reports, Movies, Cinemas, Rooms, Concessions, Checkout & Internal Services).',
    license: {
      name: 'MIT',
      identifier: 'MIT',
    },
  },
  servers: [{ url: '/', description: 'API service' }],
});

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outPath = path.resolve(__dirname, '../../../../docs/openapi.yaml');
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, YAML.stringify(document));
console.log(`Generated ${outPath}`);
