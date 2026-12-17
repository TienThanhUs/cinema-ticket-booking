import { z } from 'zod';
import { showtimeFormatSchema } from './showtimes.js';
import { roomSeatTypeSchema } from './rooms.js';

export const pricingRuleInputSchema = z.strictObject({
  cinemaId: z.uuid(),
  format: showtimeFormatSchema,
  seatType: roomSeatTypeSchema,
  unitPrice: z.number().int().min(0).max(100_000_000),
});

export const listPricingRulesQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(100_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  cinemaId: z.uuid().optional(),
  format: showtimeFormatSchema.optional(),
  seatType: roomSeatTypeSchema.optional(),
  sort: z.enum(['cinemaName', 'format', 'seatType', 'unitPrice']).default('cinemaName'),
  order: z.enum(['asc', 'desc']).default('asc'),
});

export const pricingRuleIdParamSchema = z.object({ id: z.uuid() });
export const pricingRuleDtoSchema = pricingRuleInputSchema.extend({
  id: z.uuid(),
  cinemaName: z.string(),
});
