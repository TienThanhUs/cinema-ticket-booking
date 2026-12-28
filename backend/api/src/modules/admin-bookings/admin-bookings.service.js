import { HttpError } from '@cinema/shared/server/http';

export function createAdminBookingsService({ adminBookingsRepo }) {
  return {
    list(query, options) {
      return adminBookingsRepo.list(query, options);
    },

    async getById(id) {
      const booking = await adminBookingsRepo.findById(id);
      if (!booking) {
        throw new HttpError(404, 'Không tìm thấy đơn đặt chỗ');
      }
      return booking;
    },

    cancel(id, { reason } = {}) {
      return adminBookingsRepo.cancel(id, { reason });
    },
  };
}
