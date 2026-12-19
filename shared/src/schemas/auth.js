import { z } from 'zod';

const vnPhoneRegex = /^(0|\+84)[0-9]{9}$/;

export const emailSchema = z
  .string({ error: 'Vui lòng nhập email' })
  .trim()
  .toLowerCase()
  .email('Địa chỉ email không hợp lệ')
  .max(255, 'Email tối đa 255 ký tự');

export const passwordSchema = z
  .string({ error: 'Vui lòng nhập mật khẩu' })
  .min(8, 'Mật khẩu phải có ít nhất 8 ký tự')
  .max(128, 'Mật khẩu tối đa 128 ký tự')
  .regex(/[A-Z]/, 'Mật khẩu phải chứa ít nhất 1 chữ in hoa')
  .regex(/[a-z]/, 'Mật khẩu phải chứa ít nhất 1 chữ thường')
  .regex(/[0-9]/, 'Mật khẩu phải chứa ít nhất 1 chữ số');

export const fullNameSchema = z
  .string({ error: 'Vui lòng nhập họ và tên' })
  .trim()
  .min(2, 'Họ và tên phải có ít nhất 2 ký tự')
  .max(120, 'Họ và tên tối đa 120 ký tự');

export const phoneSchema = z
  .string()
  .trim()
  .regex(vnPhoneRegex, 'Số điện thoại Việt Nam không hợp lệ (ví dụ: 0912345678)')
  .optional()
  .or(z.literal(''));

export const registerSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
  fullName: fullNameSchema,
  phone: phoneSchema,
});

export const loginSchema = z.object({
  email: emailSchema,
  password: z
    .string({ error: 'Vui lòng nhập mật khẩu' })
    .min(1, 'Vui lòng nhập mật khẩu')
    .max(128, 'Mật khẩu tối đa 128 ký tự'),
});

export const verifyEmailSchema = z.object({
  token: z
    .string({ error: 'Thiếu mã xác thực' })
    .trim()
    .min(16, 'Mã xác thực không hợp lệ')
    .max(256, 'Mã xác thực không hợp lệ'),
});

export const forgotPasswordSchema = z.object({
  email: emailSchema,
});

export const resetPasswordSchema = z.object({
  token: z
    .string({ error: 'Thiếu mã đặt lại mật khẩu' })
    .trim()
    .min(16, 'Mã đặt lại mật khẩu không hợp lệ')
    .max(256, 'Mã đặt lại mật khẩu không hợp lệ'),
  newPassword: passwordSchema,
});

export const changePasswordSchema = z
  .object({
    currentPassword: z
      .string({ error: 'Vui lòng nhập mật khẩu hiện tại' })
      .min(1, 'Vui lòng nhập mật khẩu hiện tại')
      .max(128, 'Mật khẩu tối đa 128 ký tự'),
    newPassword: passwordSchema,
  })
  .refine((data) => data.currentPassword !== data.newPassword, {
    message: 'Mật khẩu mới không được trùng mật khẩu hiện tại',
    path: ['newPassword'],
  });

export const updateProfileSchema = z
  .object({
    fullName: fullNameSchema.optional(),
    phone: phoneSchema,
  })
  .refine((data) => data.fullName !== undefined || data.phone !== undefined, {
    message: 'Vui lòng cung cấp ít nhất một thông tin cần cập nhật',
  });

export const verifyEmailNotificationSchema = z.strictObject({
  email: emailSchema,
  fullName: fullNameSchema,
  verifyUrl: z.url('Đường dẫn xác thực không hợp lệ').max(2048),
});

export const resetPasswordNotificationSchema = z.strictObject({
  email: emailSchema,
  fullName: fullNameSchema,
  resetUrl: z.url('Đường dẫn đặt lại mật khẩu không hợp lệ').max(2048),
});
