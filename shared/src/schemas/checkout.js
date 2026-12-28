import { z } from 'zod';

export const uuid = z.uuid();
export const amount = z.number().int().nonnegative().max(100_000_000);
export const dateTime = z.iso.datetime();
export const concessionInput = z.strictObject({
  name: z.string().trim().min(1).max(100),
  description: z.string().trim().max(500).default(''),
  price: amount,
  active: z.boolean().default(true),
});
export const concession = concessionInput.extend({ id: uuid });
export const pagination = z.object({
  page: z.coerce.number().int().min(1).max(100_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  sort: z.enum(['name', 'price']).default('name'),
});
export const contact = z.strictObject({
  name: z.string().trim().min(1, 'Vui lòng nhập họ tên').max(100),
  email: z.email('Email không hợp lệ').max(254),
});
export const checkoutInput = z.strictObject({
  holdId: uuid,
  items: z
    .array(
      z.strictObject({
        concessionId: uuid,
        quantity: z.number().int().min(1).max(20),
      })
    )
    .max(20)
    .refine((items) => new Set(items.map((item) => item.concessionId)).size === items.length),
  contact,
  expectedTotal: amount,
});
export const demoOutcome = z.enum(['succeeded', 'failed']);
export const startPayment = z.strictObject({ outcome: demoOutcome });
export const paymentInput = startPayment.extend({
  attemptId: uuid,
  checkoutId: uuid,
  amount,
  expiresAt: dateTime,
});
export const paymentResult = z.strictObject({
  attemptId: uuid,
  checkoutId: uuid,
  amount,
  status: z.enum(['succeeded', 'failed', 'expired']),
  settledAt: dateTime,
});
export const paymentEvent = paymentResult.extend({ eventId: uuid });
export const bookingLookup = z.strictObject({
  code: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9_-]{22,64}$/, 'Mã đặt chỗ không hợp lệ'),
});
export const holdDetails = z.object({
  movieTitle: z.string(),
  cinemaName: z.string(),
  startsAt: dateTime,
  expiresAt: dateTime,
  seats: z.array(z.string()).min(1),
  ticketTotal: amount,
});
export const checkoutView = z.object({
  id: uuid,
  status: z.enum(['ready', 'pending', 'succeeded', 'failed', 'expired']),
  hold: holdDetails,
  total: amount,
  items: z.array(
    z.object({ name: z.string(), price: amount, quantity: z.number().int().positive() })
  ),
  bookingCode: z.string().nullable(),
});
export const bookingView = holdDetails
  .pick({
    movieTitle: true,
    cinemaName: true,
    startsAt: true,
    seats: true,
  })
  .extend({
    status: z.enum(['confirmed', 'pending', 'expired', 'cancelled']),
    maskedEmail: z.string().optional(),
    cancellation: z.object({ bookingId: uuid }).optional(),
  });
export const ticketEvent = z.strictObject({
  eventId: uuid,
  checkoutId: uuid,
  bookingCode: bookingLookup.shape.code,
  contact,
  hold: holdDetails,
});
