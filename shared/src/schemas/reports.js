import { z } from 'zod';
import { uuidSchema } from './users.js';

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;

export const REPORT_GROUP_BY = ['day', 'week', 'month'];

export const reportsQuerySchema = z
  .object({
    from: z.string().regex(isoDateRegex, 'Ngày bắt đầu phải theo định dạng YYYY-MM-DD').optional(),
    to: z.string().regex(isoDateRegex, 'Ngày kết thúc phải theo định dạng YYYY-MM-DD').optional(),
    groupBy: z
      .enum(REPORT_GROUP_BY, { error: 'Nhóm thời gian phải là day, week hoặc month' })
      .default('day'),
    cinemaId: uuidSchema.optional(),
    movieId: uuidSchema.optional(),
  })
  .refine((data) => !data.from || !data.to || data.from <= data.to, {
    message: 'Ngày bắt đầu không được lớn hơn ngày kết thúc',
    path: ['to'],
  });
