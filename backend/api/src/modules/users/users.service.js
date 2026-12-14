import { AppError } from '../../utils/errors.js';
import { hashPassword } from '../../utils/password.js';
import { toUserDto } from '../auth/auth.dto.js';

export function createUsersService({ usersRepo }) {
  return {
    async listUsers(query) {
      const { rows, total } = await usersRepo.listUsers(query);
      const totalPages = Math.max(1, Math.ceil(total / query.pageSize));
      return {
        items: rows.map(toUserDto),
        meta: {
          page: query.page,
          pageSize: query.pageSize,
          total,
          totalPages,
        },
      };
    },

    async getUserById(id) {
      const user = await usersRepo.findById(id);
      if (!user) {
        throw new AppError({
          status: 404,
          code: 'USER_NOT_FOUND',
          title: 'Không tìm thấy người dùng',
          detail: 'Tài khoản người dùng không tồn tại.',
        });
      }
      return toUserDto(user);
    },

    async createUser({ email, password, fullName, phone, role, cinemaId, isActive }) {
      const existing = await usersRepo.findByEmail(email);
      if (existing) {
        throw new AppError({
          status: 409,
          code: 'EMAIL_EXISTS',
          title: 'Email đã tồn tại',
          detail: 'Địa chỉ email này đã được sử dụng bởi tài khoản khác.',
        });
      }

      const passwordHash = await hashPassword(password);
      const normalizedCinemaId = ['staff', 'manager'].includes(role) ? cinemaId : null;

      const created = await usersRepo.createUser({
        email,
        passwordHash,
        fullName,
        phone,
        role,
        cinemaId: normalizedCinemaId,
        isActive,
        emailVerifiedAt: new Date(),
      });

      return toUserDto(created);
    },

    async updateUser(id, updates, actorUser) {
      const existing = await usersRepo.findById(id);
      if (!existing) {
        throw new AppError({
          status: 404,
          code: 'USER_NOT_FOUND',
          title: 'Không tìm thấy người dùng',
          detail: 'Tài khoản người dùng không tồn tại.',
        });
      }

      if (actorUser && String(actorUser.id) === String(id)) {
        if (updates.isActive === false) {
          throw new AppError({
            status: 400,
            code: 'CANNOT_LOCK_SELF',
            title: 'Không thể tự khóa tài khoản',
            detail: 'Quản trị viên không thể tự khóa tài khoản đang đăng nhập.',
          });
        }
        if (updates.role && updates.role !== 'admin') {
          throw new AppError({
            status: 400,
            code: 'CANNOT_DEMOTE_SELF',
            title: 'Không thể tự hạ quyền',
            detail: 'Quản trị viên không thể tự hạ quyền của chính mình.',
          });
        }
      }

      const nextRole = updates.role ?? existing.role;
      const nextCinemaId = updates.cinemaId !== undefined ? updates.cinemaId : existing.cinema_id;

      if (['staff', 'manager'].includes(nextRole) && !nextCinemaId) {
        throw new AppError({
          status: 422,
          code: 'CINEMA_REQUIRED_FOR_ROLE',
          title: 'Thiếu thông tin cụm rạp',
          detail: 'Nhân viên rạp và quản lý rạp bắt buộc phải gắn với một cụm rạp.',
          errors: {
            cinemaId: ['Nhân viên rạp và quản lý rạp bắt buộc phải gắn với một cụm rạp'],
          },
        });
      }

      const finalUpdates = {
        ...updates,
        cinemaId: ['staff', 'manager'].includes(nextRole) ? nextCinemaId : null,
      };

      const shouldRevokeTokens =
        updates.isActive === false ||
        (updates.role !== undefined && updates.role !== existing.role) ||
        (updates.cinemaId !== undefined && updates.cinemaId !== existing.cinema_id);

      const updated = await usersRepo.updateUser(id, finalUpdates, {
        revokeTokens: shouldRevokeTokens,
      });

      return toUserDto(updated);
    },
  };
}
