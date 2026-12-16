import { z } from 'zod';

export const showtimeFormatSchema = z.enum(['2d', '3d', 'imax']);
export const showtimeStatusSchema = z.enum([
  'scheduled',
  'on_sale',
  'started',
  'completed',
  'cancelled',
]);

export const showtimeInputSchema = z.strictObject({
  cinemaId: z.uuid(),
  movieId: z.uuid(),
  roomId: z.uuid(),
  format: showtimeFormatSchema,
  startsAt: z.iso.datetime(),
  status: z.enum(['scheduled', 'on_sale']).default('scheduled'),
});

export const updateShowtimeStatusSchema = z.strictObject({ status: showtimeStatusSchema });

export const listShowtimesQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(100_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  q: z.string().trim().max(120).optional(),
  cinemaId: z.uuid().optional(),
  movieId: z.uuid().optional(),
  roomId: z.uuid().optional(),
  format: showtimeFormatSchema.optional(),
  status: showtimeStatusSchema.optional(),
  dateFrom: z.iso.date().optional(),
  dateTo: z.iso.date().optional(),
  sort: z.enum(['startsAt', 'movieTitle', 'cinemaName']).default('startsAt'),
  order: z.enum(['asc', 'desc']).default('asc'),
});

export const showtimeIdParamSchema = z.object({ id: z.uuid() });
export const showtimeDtoSchema = z.object({
  id: z.uuid(),
  cinemaId: z.uuid(),
  cinemaName: z.string(),
  movieId: z.uuid(),
  movieTitle: z.string(),
  roomId: z.uuid(),
  roomName: z.string(),
  format: showtimeFormatSchema,
  startsAt: z.string(),
  status: showtimeStatusSchema,
  seatCount: z.number().int().nonnegative(),
});
