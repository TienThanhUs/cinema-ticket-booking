import { z } from 'zod';
import { emailSchema, fullNameSchema, passwordSchema, phoneSchema } from './auth.js';

export const USER_ROLES = ['customer', 'staff', 'manager', 'admin'];
export const USER_SORT_FIELDS = ['createdAt', 'fullName', 'email', 'role'];

export const userRoleSchema = z.enum(USER_ROLES, {
  error: 'Vai trò người dùng không hợp lệ',
});

export const uuidSchema = z.string().uuid('Mã định danh (UUID) không hợp lệ');

export const listUsersQuerySchema = z.object({
  page: z.coerce.number().int().min(1, 'Số trang tối thiểu là 1').default(1),
  pageSize: z.coerce
    .number()
    .int()
    .min(1, 'Kích thước trang tối thiểu là 1')
    .max(100, 'Kích thước trang tối đa là 100')
    .default(20),
  q: z.string().trim().max(120, 'Từ khóa tìm kiếm tối đa 120 ký tự').optional(),
  role: userRoleSchema.optional(),
  isActive: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
  cinemaId: uuidSchema.optional(),
  sort: z.enum(USER_SORT_FIELDS, { error: 'Trường sắp xếp không hợp lệ' }).default('createdAt'),
  order: z.enum(['asc', 'desc'], { error: 'Thứ tự sắp xếp không hợp lệ' }).default('desc'),
});

export const createUserSchema = z
  .object({
    email: emailSchema,
    password: passwordSchema,
    fullName: fullNameSchema,
    phone: phoneSchema,
    role: userRoleSchema.default('staff'),
    cinemaId: uuidSchema.nullable().optional(),
    isActive: z.boolean().default(true),
  })
  .refine((data) => !['staff', 'manager'].includes(data.role) || Boolean(data.cinemaId), {
    message: 'Nhân viên rạp và quản lý rạp bắt buộc phải gắn với một cụm rạp',
    path: ['cinemaId'],
  });

export const updateUserSchema = z
  .object({
    fullName: fullNameSchema.optional(),
    phone: phoneSchema,
    role: userRoleSchema.optional(),
    cinemaId: uuidSchema.nullable().optional(),
    isActive: z.boolean().optional(),
  })
  .refine(
    (data) =>
      data.fullName !== undefined ||
      data.phone !== undefined ||
      data.role !== undefined ||
      data.cinemaId !== undefined ||
      data.isActive !== undefined,
    { message: 'Vui lòng cung cấp ít nhất một trường cần cập nhật' }
  );

export const userIdParamSchema = z.object({
  id: uuidSchema,
});

export const userDtoSchema = z.object({
  id: uuidSchema,
  email: z.string().email(),
  fullName: z.string(),
  phone: z.string().nullable(),
  role: userRoleSchema,
  cinemaId: uuidSchema.nullable(),
  emailVerifiedAt: z.string().datetime().nullable(),
  isActive: z.boolean(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
