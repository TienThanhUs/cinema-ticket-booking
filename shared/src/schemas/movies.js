import { z } from 'zod';

export const movieStatusSchema = z.enum(['draft', 'published', 'archived']);

export const movieInputSchema = z.strictObject({
  title: z.string().trim().min(1).max(255),
  slug: z
    .string()
    .trim()
    .min(1)
    .max(255)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug chỉ gồm chữ thường, số và dấu gạch ngang'),
  synopsis: z.string().trim().max(10000).default(''),
  posterUrl: z
    .union([z.url().max(2048), z.literal('')])
    .nullable()
    .default(null),
  durationMinutes: z.number().int().positive().max(600),
  ageRating: z.string().trim().min(1).max(16).default('P'),
  releaseDate: z.iso.date().nullable().default(null),
  language: z.string().trim().min(1).max(64),
  status: movieStatusSchema.default('draft'),
  genreIds: z
    .array(z.uuid())
    .max(20)
    .default([])
    .refine((ids) => new Set(ids).size === ids.length),
});

export const listMoviesQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(100_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  q: z.string().trim().max(120).optional(),
  genreId: z.uuid().optional(),
  nowShowing: z
    .enum(['true', 'false'])
    .optional()
    .describe('Lọc phim có hoặc không có suất on_sale trong tương lai'),
  status: movieStatusSchema.optional(),
  sort: z.enum(['title', 'releaseDate', 'createdAt']).default('title'),
  order: z.enum(['asc', 'desc']).default('asc'),
});

export const listGenresQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(100_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(100),
  q: z.string().trim().max(120).optional(),
});

export const genreDtoSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  slug: z.string(),
});

export const movieIdParamSchema = z.object({ id: z.uuid() });
export const movieSlugParamSchema = z.object({ slug: z.string().min(1).max(255) });
export const movieIdentifierParamSchema = z.object({
  identifier: z.string().min(1).max(255).describe('UUID hoặc slug phim'),
});

export const movieDtoSchema = z.object({
  id: z.uuid(),
  title: z.string(),
  slug: z.string(),
  synopsis: z.string(),
  posterUrl: z.string().nullable(),
  durationMinutes: z.number().int(),
  ageRating: z.string(),
  releaseDate: z.string().nullable(),
  language: z.string(),
  status: movieStatusSchema,
  genres: z.array(z.object({ id: z.uuid(), name: z.string(), slug: z.string() })),
});
