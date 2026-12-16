import {
  listRoomsQuerySchema,
  roomDtoSchema,
  roomIdParamSchema,
  roomInputSchema,
} from '@cinema/shared';
import { z } from 'zod';

const roomResponse = z.object({ data: roomDtoSchema });
const roomListResponse = z.object({
  data: z.array(roomDtoSchema),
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
      }),
    },
  },
});
const bearerSecurity = [{ bearerAuth: [] }];

export function registerRoomOpenApi(registry) {
  registry.registerPath({
    method: 'get',
    path: '/api/v1/admin/rooms',
    operationId: 'listRooms',
    tags: ['Rooms'],
    summary: 'Tìm kiếm, lọc và phân trang phòng chiếu',
    security: bearerSecurity,
    request: { query: listRoomsQuerySchema },
    responses: {
      200: {
        description: 'Danh sách phòng chiếu',
        content: { 'application/json': { schema: roomListResponse } },
      },
      401: problemResponse('Chưa xác thực'),
      403: problemResponse('Không có quyền quản lý phòng chiếu'),
    },
  });
  registry.registerPath({
    method: 'post',
    path: '/api/v1/admin/rooms',
    operationId: 'createRoom',
    tags: ['Rooms'],
    summary: 'Tạo phòng chiếu cùng sơ đồ ghế',
    security: bearerSecurity,
    request: { body: { content: { 'application/json': { schema: roomInputSchema } } } },
    responses: {
      201: {
        description: 'Phòng và sơ đồ ghế đã được tạo',
        content: { 'application/json': { schema: roomResponse } },
      },
      409: problemResponse('Phòng bị trùng tên trong cụm rạp'),
      422: problemResponse('Dữ liệu phòng hoặc sơ đồ ghế không hợp lệ'),
    },
  });
  registry.registerPath({
    method: 'get',
    path: '/api/v1/admin/rooms/{id}',
    operationId: 'getRoom',
    tags: ['Rooms'],
    summary: 'Xem phòng chiếu và sơ đồ ghế',
    security: bearerSecurity,
    request: { params: roomIdParamSchema },
    responses: {
      200: {
        description: 'Chi tiết phòng chiếu và danh sách ghế',
        content: { 'application/json': { schema: roomResponse } },
      },
      404: problemResponse('Không tìm thấy phòng chiếu'),
    },
  });
  registry.registerPath({
    method: 'put',
    path: '/api/v1/admin/rooms/{id}',
    operationId: 'updateRoom',
    tags: ['Rooms'],
    summary: 'Cập nhật phòng chiếu và sơ đồ ghế',
    security: bearerSecurity,
    request: {
      params: roomIdParamSchema,
      body: { content: { 'application/json': { schema: roomInputSchema } } },
    },
    responses: {
      200: {
        description: 'Phòng chiếu đã được cập nhật',
        content: { 'application/json': { schema: roomResponse } },
      },
      404: problemResponse('Không tìm thấy phòng chiếu'),
      409: problemResponse('Phòng đang được tham chiếu'),
      422: problemResponse('Dữ liệu phòng hoặc sơ đồ ghế không hợp lệ'),
    },
  });
  registry.registerPath({
    method: 'delete',
    path: '/api/v1/admin/rooms/{id}',
    operationId: 'deactivateRoom',
    tags: ['Rooms'],
    summary: 'Ngừng hoạt động phòng chiếu',
    security: bearerSecurity,
    request: { params: roomIdParamSchema },
    responses: {
      204: { description: 'Phòng chiếu đã ngừng hoạt động' },
      404: problemResponse('Không tìm thấy phòng chiếu'),
    },
  });
}
