import {
  adminBookingDetailDto,
  adminBookingIdParamSchema,
  adminBookingListItemDto,
  adminCancelBookingInputSchema,
  adminCancelBookingResultDto,
  listAdminBookingsQuerySchema,
} from '@cinema/shared';
import { z } from 'zod';

const listResponse = z.object({
  data: z.array(adminBookingListItemDto),
  meta: z.object({
    page: z.number().int(),
    pageSize: z.number().int(),
    total: z.number().int(),
    totalPages: z.number().int(),
  }),
});

const detailResponse = z.object({ data: adminBookingDetailDto });
const cancelResponse = z.object({ data: adminCancelBookingResultDto });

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

export function registerAdminBookingsOpenApi(registry) {
  registry.registerPath({
    method: 'get',
    path: '/api/v1/admin/bookings',
    operationId: 'listAdminBookings',
    tags: ['Admin Bookings'],
    summary: 'Danh sách đơn đặt chỗ phân trang, lọc theo rạp (manager tự động khóa phạm vi rạp)',
    security: bearer,
    request: { query: listAdminBookingsQuerySchema },
    responses: {
      200: {
        description: 'Danh sách đơn đặt chỗ',
        content: { 'application/json': { schema: listResponse } },
      },
      401: problem('Chưa xác thực'),
      403: problem('Không có quyền hoặc truy vấn ngoài cụm rạp được phân công'),
      422: problem('Tham số lọc hoặc phân trang không hợp lệ'),
    },
  });

  registry.registerPath({
    method: 'get',
    path: '/api/v1/admin/bookings/{id}',
    operationId: 'getAdminBookingById',
    tags: ['Admin Bookings'],
    summary: 'Xem chi tiết một đơn đặt chỗ kèm ghế và trạng thái check-in',
    security: bearer,
    request: { params: adminBookingIdParamSchema },
    responses: {
      200: {
        description: 'Chi tiết đơn đặt chỗ',
        content: { 'application/json': { schema: detailResponse } },
      },
      401: problem('Chưa xác thực'),
      403: problem('Không có quyền trên cụm rạp của đơn đặt chỗ'),
      404: problem('Không tìm thấy đơn đặt chỗ'),
      422: problem('bookingId không hợp lệ'),
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/api/v1/admin/bookings/{id}/cancel',
    operationId: 'cancelAdminBooking',
    tags: ['Admin Bookings'],
    summary: 'Hủy đơn đặt chỗ (chặn khi vé đã check-in hoặc suất chiếu đã bắt đầu) và nhả ghế',
    security: bearer,
    request: {
      params: adminBookingIdParamSchema,
      body: {
        content: { 'application/json': { schema: adminCancelBookingInputSchema } },
      },
    },
    responses: {
      200: {
        description: 'Đơn đặt chỗ đã được hủy và ghế đã được mở bán lại',
        content: { 'application/json': { schema: cancelResponse } },
      },
      401: problem('Chưa xác thực'),
      403: problem('Không có quyền trên cụm rạp của đơn đặt chỗ'),
      404: problem('Không tìm thấy đơn đặt chỗ'),
      409: problem('Vé đã check-in, suất chiếu đã bắt đầu hoặc trạng thái không thể hủy'),
      422: problem('Dữ liệu đầu vào không hợp lệ'),
    },
  });
}
