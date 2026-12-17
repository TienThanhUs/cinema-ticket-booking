import { z } from 'zod';

export const cinemaStatusSchema = z.enum(['active', 'inactive']);

export const cinemaInputSchema = z.strictObject({
  name: z.string().trim().min(1).max(180),
  slug: z
    .string()
    .trim()
    .min(1)
    .max(200)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug chỉ gồm chữ thường, số và dấu gạch ngang'),
  address: z.string().trim().min(1).max(500),
  city: z.string().trim().min(1).max(100),
  status: cinemaStatusSchema.default('active'),
});

export const listCinemasQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(100_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  q: z.string().trim().max(120).optional(),
  city: z.string().trim().max(100).optional(),
  status: cinemaStatusSchema.optional(),
  sort: z.enum(['name', 'city', 'createdAt']).default('name'),
  order: z.enum(['asc', 'desc']).default('asc'),
});

export const cinemaIdParamSchema = z.object({ id: z.uuid() });

export const cinemaDtoSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  slug: z.string(),
  address: z.string(),
  city: z.string(),
  status: cinemaStatusSchema,
});
