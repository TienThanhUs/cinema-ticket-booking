import {
  cinemaDtoSchema,
  cinemaIdParamSchema,
  cinemaInputSchema,
  listCinemasQuerySchema,
} from '@cinema/shared';
import { z } from 'zod';

const cinemaResponse = z.object({ data: cinemaDtoSchema });
const cinemaListResponse = z.object({
  data: z.array(cinemaDtoSchema),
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
      schema: z.object({
        type: z.string(),
        title: z.string(),
        status: z.number().int(),
        detail: z.string().optional(),
        code: z.string().optional(),
      }),
    },
  },
});
const bearerSecurity = [{ bearerAuth: [] }];

export function registerCinemaOpenApi(registry) {
  registry.registerPath({
    method: 'get',
    path: '/api/v1/cinemas',
    operationId: 'listActiveCinemas',
    tags: ['Cinemas'],
    summary: 'Danh sách cụm rạp đang hoạt động',
    security: [],
    request: { query: listCinemasQuerySchema },
    responses: {
      200: {
        description: 'Danh sách cụm rạp có phân trang',
        content: { 'application/json': { schema: cinemaListResponse } },
      },
    },
  });

  registry.registerPath({
    method: 'get',
    path: '/api/v1/admin/cinemas',
    operationId: 'listCinemasAdmin',
    tags: ['Cinemas'],
    summary: 'Tìm kiếm và lọc cụm rạp trong trang quản trị',
    security: bearerSecurity,
    request: { query: listCinemasQuerySchema },
    responses: {
      200: {
        description: 'Danh sách cụm rạp quản trị',
        content: { 'application/json': { schema: cinemaListResponse } },
      },
      401: problemResponse('Chưa xác thực'),
      403: problemResponse('Không có quyền quản lý cụm rạp'),
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/api/v1/admin/cinemas',
    operationId: 'createCinema',
    tags: ['Cinemas'],
    summary: 'Tạo cụm rạp',
    security: bearerSecurity,
    request: { body: { content: { 'application/json': { schema: cinemaInputSchema } } } },
    responses: {
      201: {
        description: 'Cụm rạp đã được tạo',
        content: { 'application/json': { schema: cinemaResponse } },
      },
      409: problemResponse('Slug cụm rạp đã được sử dụng'),
      422: problemResponse('Dữ liệu cụm rạp không hợp lệ'),
    },
  });

  registry.registerPath({
    method: 'get',
    path: '/api/v1/admin/cinemas/{id}',
    operationId: 'getCinemaAdmin',
    tags: ['Cinemas'],
    summary: 'Lấy chi tiết cụm rạp',
    security: bearerSecurity,
    request: { params: cinemaIdParamSchema },
    responses: {
      200: {
        description: 'Thông tin cụm rạp',
        content: { 'application/json': { schema: cinemaResponse } },
      },
      404: problemResponse('Không tìm thấy cụm rạp'),
    },
  });

  registry.registerPath({
    method: 'put',
    path: '/api/v1/admin/cinemas/{id}',
    operationId: 'updateCinema',
    tags: ['Cinemas'],
    summary: 'Cập nhật cụm rạp',
    security: bearerSecurity,
    request: {
      params: cinemaIdParamSchema,
      body: { content: { 'application/json': { schema: cinemaInputSchema } } },
    },
    responses: {
      200: {
        description: 'Cụm rạp đã được cập nhật',
        content: { 'application/json': { schema: cinemaResponse } },
      },
      404: problemResponse('Không tìm thấy cụm rạp'),
      409: problemResponse('Slug cụm rạp đã được sử dụng'),
    },
  });

  registry.registerPath({
    method: 'delete',
    path: '/api/v1/admin/cinemas/{id}',
    operationId: 'deactivateCinema',
    tags: ['Cinemas'],
    summary: 'Ngừng hoạt động cụm rạp',
    security: bearerSecurity,
    request: { params: cinemaIdParamSchema },
    responses: {
      204: { description: 'Cụm rạp đã ngừng hoạt động' },
      404: problemResponse('Không tìm thấy cụm rạp'),
    },
  });
}
