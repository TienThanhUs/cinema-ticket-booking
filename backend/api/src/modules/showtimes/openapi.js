import {
  listShowtimesQuerySchema,
  showtimeDtoSchema,
  showtimeIdParamSchema,
  showtimeInputSchema,
  updateShowtimeStatusSchema,
} from '@cinema/shared';
import { z } from 'zod';

const listResponse = z.object({
  data: z.array(showtimeDtoSchema),
  meta: z.object({
    page: z.number().int(),
    pageSize: z.number().int(),
    total: z.number().int(),
    totalPages: z.number().int(),
  }),
});
const detailResponse = z.object({ data: showtimeDtoSchema });
const problem = (description) => ({
  description,
  content: {
    'application/problem+json': {
      schema: z.object({
        type: z.string(),
        title: z.string(),
        status: z.number().int(),
        detail: z.string().optional(),
      }),
    },
  },
});
const bearer = [{ bearerAuth: [] }];

export function registerShowtimeOpenApi(registry) {
  registry.registerPath({
    method: 'get',
    path: '/api/v1/showtimes',
    operationId: 'listPublicShowtimes',
    tags: ['Showtimes'],
    summary: 'Tìm suất chiếu đang mở bán',
    security: [],
    request: { query: listShowtimesQuerySchema },
    responses: {
      200: {
        description: 'Danh sách suất chiếu',
        content: { 'application/json': { schema: listResponse } },
      },
    },
  });
  registry.registerPath({
    method: 'get',
    path: '/api/v1/admin/showtimes',
    operationId: 'listShowtimesAdmin',
    tags: ['Showtimes'],
    summary: 'Tìm kiếm, lọc và phân trang suất chiếu',
    security: bearer,
    request: { query: listShowtimesQuerySchema },
    responses: {
      200: {
        description: 'Danh sách suất chiếu',
        content: { 'application/json': { schema: listResponse } },
      },
      403: problem('Không có quyền trên cụm rạp'),
    },
  });
  registry.registerPath({
    method: 'post',
    path: '/api/v1/admin/showtimes',
    operationId: 'createShowtime',
    tags: ['Showtimes'],
    summary: 'Lập suất chiếu và chụp giá vé theo sơ đồ ghế',
    security: bearer,
    request: { body: { content: { 'application/json': { schema: showtimeInputSchema } } } },
    responses: {
      201: {
        description: 'Suất chiếu đã tạo',
        content: { 'application/json': { schema: detailResponse } },
      },
      422: problem('Phim, phòng hoặc bảng giá không hợp lệ'),
    },
  });
  registry.registerPath({
    method: 'put',
    path: '/api/v1/admin/showtimes/{id}',
    operationId: 'updateShowtime',
    tags: ['Showtimes'],
    summary: 'Sửa suất chiếu chưa mở bán',
    security: bearer,
    request: {
      params: showtimeIdParamSchema,
      body: { content: { 'application/json': { schema: showtimeInputSchema } } },
    },
    responses: {
      200: {
        description: 'Suất chiếu đã cập nhật',
        content: { 'application/json': { schema: detailResponse } },
      },
      409: problem('Suất đã có đặt chỗ hoặc không còn ở trạng thái scheduled'),
      404: problem('Không tìm thấy suất chiếu'),
    },
  });
  registry.registerPath({
    method: 'patch',
    path: '/api/v1/admin/showtimes/{id}/status',
    operationId: 'changeShowtimeStatus',
    tags: ['Showtimes'],
    summary: 'Chuyển trạng thái theo vòng đời suất chiếu',
    security: bearer,
    request: {
      params: showtimeIdParamSchema,
      body: { content: { 'application/json': { schema: updateShowtimeStatusSchema } } },
    },
    responses: {
      200: {
        description: 'Trạng thái đã cập nhật',
        content: { 'application/json': { schema: detailResponse } },
      },
      409: problem('Chuyển trạng thái không hợp lệ'),
    },
  });
  registry.registerPath({
    method: 'delete',
    path: '/api/v1/admin/showtimes/{id}',
    operationId: 'cancelShowtime',
    tags: ['Showtimes'],
    summary: 'Hủy suất chiếu',
    security: bearer,
    request: { params: showtimeIdParamSchema },
    responses: {
      204: { description: 'Suất chiếu đã hủy' },
      409: problem('Suất có đặt chỗ hoặc ghế đang được giữ'),
    },
  });
}
