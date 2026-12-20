import { z } from 'zod';
import { bookingSeatDto, bookingStatusSchema } from './seat-booking.js';
import { showtimeFormatSchema, showtimeStatusSchema } from './showtimes.js';

const uuid = z.uuid();
const dateTime = z.iso.datetime();
const amount = z.number().int().nonnegative().max(100_000_000);
const bookingCode = z.string().min(1).max(64);

export const listAdminBookingsQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).max(100_000).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(20),
    q: z.string().trim().max(120).optional(),
    status: bookingStatusSchema.optional(),
    cinemaId: uuid.optional(),
    dateFrom: z.iso.date().optional(),
    dateTo: z.iso.date().optional(),
    sort: z.enum(['createdAt', 'startsAt', 'totalAmount', 'status']).default('createdAt'),
    order: z.enum(['asc', 'desc']).default('desc'),
  })
  .refine((data) => !data.dateFrom || !data.dateTo || data.dateFrom <= data.dateTo, {
    message: 'Ngày bắt đầu không được lớn hơn ngày kết thúc',
    path: ['dateTo'],
  });

export const adminBookingIdParamSchema = z.object({
  id: uuid,
});

export const adminCancelBookingInputSchema = z.strictObject({
  reason: z.string().trim().max(255).optional(),
});

export const adminBookingShowtimeDto = z.object({
  id: uuid,
  movieId: uuid.nullable(),
  movieTitle: z.string(),
  cinemaId: uuid.nullable(),
  cinemaName: z.string(),
  screenName: z.string(),
  format: showtimeFormatSchema.nullable(),
  startsAt: dateTime,
  status: showtimeStatusSchema,
});

export const adminBookingListItemDto = z.object({
  id: uuid,
  bookingCode,
  status: bookingStatusSchema,
  totalAmount: amount,
  seatCount: z.number().int().nonnegative(),
  seatCodes: z.array(z.string()),
  customerName: z.string(),
  customerEmail: z.string(),
  customerPhone: z.string(),
  createdAt: dateTime,
  expiresAt: dateTime,
  paidAt: dateTime.nullable(),
  cancelledAt: dateTime.nullable(),
  checkedInAt: dateTime.nullable(),
  showtime: adminBookingShowtimeDto,
});

export const adminBookingDetailDto = adminBookingListItemDto.extend({
  cancellationReason: z.string().nullable(),
  checkedInBy: z.string().nullable(),
  seats: z.array(bookingSeatDto),
});

export const adminCancelBookingResultDto = z.object({
  id: uuid,
  bookingCode,
  status: z.literal('cancelled'),
  cancelledAt: dateTime,
  cancellationReason: z.string().nullable(),
});
