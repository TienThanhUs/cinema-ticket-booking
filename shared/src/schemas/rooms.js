import { z } from 'zod';

export const roomScreenTypeSchema = z.enum(['standard', 'imax']);
export const roomStatusSchema = z.enum(['active', 'inactive']);
export const roomSeatTypeSchema = z.enum(['standard', 'vip', 'couple']);

export const roomSeatInputSchema = z.strictObject({
  seatCode: z.string().trim().min(1).max(16),
  rowLabel: z.string().trim().min(1).max(8),
  colNumber: z.number().int().positive(),
  seatType: roomSeatTypeSchema,
  coupleGroup: z.string().trim().min(1).max(16).nullable().default(null),
  isBlocked: z.boolean().default(false),
});

export const roomSeatDtoSchema = roomSeatInputSchema.extend({ id: z.uuid() });

const roomSeatLayoutSchema = z
  .array(roomSeatInputSchema)
  .min(1)
  .max(1000)
  .superRefine((seats, ctx) => {
    const codes = new Set();
    const positions = new Set();
    const coupleGroups = new Map();

    seats.forEach((seat, index) => {
      if (codes.has(seat.seatCode)) {
        ctx.addIssue({ code: 'custom', path: [index, 'seatCode'], message: 'Mã ghế bị trùng' });
      }
      codes.add(seat.seatCode);
      const position = `${seat.rowLabel}:${seat.colNumber}`;
      if (positions.has(position)) {
        ctx.addIssue({
          code: 'custom',
          path: [index, 'colNumber'],
          message: 'Vị trí ghế bị trùng',
        });
      }
      positions.add(position);

      if (seat.seatType === 'couple') {
        if (!seat.coupleGroup) {
          ctx.addIssue({
            code: 'custom',
            path: [index, 'coupleGroup'],
            message: 'Ghế đôi cần mã nhóm cặp',
          });
        } else {
          if (!coupleGroups.has(seat.coupleGroup)) coupleGroups.set(seat.coupleGroup, []);
          coupleGroups.get(seat.coupleGroup).push({ ...seat, index });
        }
      } else if (seat.coupleGroup) {
        ctx.addIssue({
          code: 'custom',
          path: [index, 'coupleGroup'],
          message: 'Chỉ ghế đôi mới có mã nhóm cặp',
        });
      }
    });

    for (const [group, pair] of coupleGroups) {
      const validPair =
        pair.length === 2 &&
        pair[0].rowLabel === pair[1].rowLabel &&
        Math.abs(pair[0].colNumber - pair[1].colNumber) === 1;
      if (!validPair) {
        for (const seat of pair) {
          ctx.addIssue({
            code: 'custom',
            path: [seat.index, 'coupleGroup'],
            message: `Nhóm ghế đôi ${group} phải gồm đúng hai ghế liền nhau trên cùng hàng`,
          });
        }
      }
    }
  });

export const roomInputSchema = z.strictObject({
  cinemaId: z.uuid(),
  name: z.string().trim().min(1).max(100),
  screenType: roomScreenTypeSchema.default('standard'),
  status: roomStatusSchema.default('active'),
  seats: roomSeatLayoutSchema,
});

export const listRoomsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(100_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  q: z.string().trim().max(120).optional(),
  cinemaId: z.uuid().optional(),
  status: roomStatusSchema.optional(),
  sort: z.enum(['name', 'screenType', 'createdAt']).default('name'),
  order: z.enum(['asc', 'desc']).default('asc'),
});

export const roomIdParamSchema = z.object({ id: z.uuid() });

export const roomDtoSchema = z.object({
  id: z.uuid(),
  cinemaId: z.uuid(),
  cinemaName: z.string(),
  name: z.string(),
  screenType: roomScreenTypeSchema,
  status: roomStatusSchema,
  seatCount: z.number().int().nonnegative(),
  seats: z.array(roomSeatDtoSchema).optional(),
});
