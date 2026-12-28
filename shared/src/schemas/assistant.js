import { z } from 'zod';

export const assistantChatInputSchema = z.strictObject({
  message: z
    .string({ error: 'Vui lòng nhập câu hỏi' })
    .trim()
    .min(1, 'Vui lòng nhập câu hỏi')
    .max(500, 'Câu hỏi tối đa 500 ký tự'),
});

export const assistantShowtimeSuggestionSchema = z.object({
  id: z.uuid(),
  movieTitle: z.string(),
  cinemaName: z.string(),
  screenName: z.string(),
  format: z.enum(['2d', '3d', 'imax']),
  startsAt: z.iso.datetime(),
  minPrice: z.number().int().nonnegative().nullable(),
});

export const assistantChatResponseSchema = z.object({
  data: z.object({
    reply: z.string(),
    suggestions: z.array(assistantShowtimeSuggestionSchema),
    mode: z.enum(['gemini', 'fallback']),
  }),
});
