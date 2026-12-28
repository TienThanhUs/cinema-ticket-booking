import { z } from 'zod';

const uuid = z.uuid();
const dateTime = z.iso.datetime();
const amount = z.number().int().nonnegative().max(100_000_000);
const bookingCode = z.string().regex(/^[A-Za-z0-9_-]{22,64}$/);

export const seatTypeSchema = z.enum(['standard', 'vip', 'couple']);
export const seatDisplayStatusSchema = z.enum(['available', 'held', 'booked']);
export const bookingStatusSchema = z.enum(['pending', 'paid', 'expired', 'cancelled']);

export const createSeatHoldInput = z.strictObject({
  showtimeId: uuid,
  seatIds: z
    .array(uuid)
    .min(1, 'Vui lòng chọn ít nhất 1 ghế')
    .max(20, 'Số lượng ghế vượt quá giới hạn cho phép'),
});

export const createBookingInput = z.strictObject({
  holdId: uuid,
  customerName: z.string().trim().min(1, 'Vui lòng nhập họ tên').max(120),
  customerEmail: z.email('Email không hợp lệ').max(255),
  customerPhone: z
    .string()
    .trim()
    .regex(/^(0|\+84)[0-9]{8,11}$/, 'Số điện thoại không hợp lệ'),
});

export const cancelBookingInput = z.strictObject({
  reason: z.string().trim().max(255).optional(),
});

export const showtimeSummaryDto = z.object({
  id: uuid,
  movieTitle: z.string(),
  cinemaName: z.string(),
  screenName: z.string(),
  startsAt: dateTime,
  status: z.enum(['scheduled', 'cancelled', 'completed']),
});

export const showtimeSeatDto = z.object({
  id: uuid,
  seatCode: z.string(),
  rowLabel: z.string(),
  colNumber: z.number().int().positive(),
  seatType: seatTypeSchema,
  coupleGroup: z.string().nullable(),
  price: amount,
  status: seatDisplayStatusSchema,
});

export const seatMapResponseDto = z.object({
  showtime: showtimeSummaryDto,
  seats: z.array(showtimeSeatDto),
  meta: z.object({
    maxSeatsPerHold: z.number().int().positive(),
    holdTtlSeconds: z.number().int().positive(),
  }),
});

export const seatHoldSeatDto = z.object({
  id: uuid,
  seatCode: z.string(),
  seatType: seatTypeSchema,
  price: amount,
});

export const seatHoldDto = z.object({
  holdId: uuid,
  holdToken: z.string(),
  showtimeId: uuid,
  expiresAt: dateTime,
  totalAmount: amount,
  seats: z.array(seatHoldSeatDto),
});

export const releaseSeatHoldDto = z.object({
  holdId: uuid,
  status: z.literal('released'),
});

export const bookingSeatDto = z.object({
  seatCode: z.string(),
  seatType: seatTypeSchema,
  unitPrice: amount,
});

export const bookingDto = z.object({
  id: uuid,
  bookingCode,
  status: bookingStatusSchema,
  showtimeId: uuid,
  showtime: showtimeSummaryDto.optional(),
  totalAmount: amount,
  expiresAt: dateTime,
  paidAt: dateTime.nullable(),
  cancelledAt: dateTime.nullable(),
  customerName: z.string(),
  customerEmail: z.string(),
  customerPhone: z.string(),
  guestToken: z.string().nullable().optional(),
  seats: z.array(bookingSeatDto),
});

export const bookingHistoryQuery = z.strictObject({
  page: z.coerce.number().int().min(1).max(100_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export const bookingHistoryItemDto = bookingDto
  .pick({ id: true, bookingCode: true, status: true, totalAmount: true })
  .extend({
    createdAt: dateTime,
    showtime: showtimeSummaryDto.omit({ status: true }),
  });

export const bookingHistoryDto = z.object({
  data: z.array(bookingHistoryItemDto),
  meta: z.object({
    page: z.number().int().min(1).max(100_000),
    pageSize: z.number().int().min(1).max(100),
    total: z.number().int().nonnegative(),
  }),
});

export const cancelBookingResultDto = z.object({
  id: uuid,
  bookingCode,
  status: z.literal('cancelled'),
  cancelledAt: dateTime,
});

export const confirmPaymentResultDto = z.object({
  id: uuid,
  bookingCode,
  status: z.literal('paid'),
  paidAt: dateTime,
});

export const checkinInput = z.strictObject({ bookingCode });
export const checkinResultDto = z.object({
  bookingCode,
  movieTitle: z.string(),
  cinemaName: z.string(),
  seats: z.array(z.string()).min(1),
  checkedInAt: dateTime,
});
