import { HttpError } from '@cinema/shared/server/http';

const transitions = {
  scheduled: ['on_sale', 'cancelled'],
  on_sale: ['started', 'cancelled'],
  started: ['completed'],
  completed: [],
  cancelled: [],
};

export function createShowtimesService({ showtimesRepo }) {
  async function validateSchedule(input) {
    const { movie, room, rules, seats } = await showtimesRepo.findSchedulingContext(input);
    if (!movie || movie.status !== 'published')
      throw new HttpError(422, 'Phim không tồn tại hoặc chưa phát hành');
    if (!room || room.cinema_id !== input.cinemaId)
      throw new HttpError(422, 'Phòng chiếu không thuộc cụm rạp đã chọn');
    if (room.room_status !== 'active' || room.cinema_status !== 'active')
      throw new HttpError(422, 'Phòng chiếu hoặc cụm rạp đang ngừng hoạt động');
    if (!seats.length) throw new HttpError(422, 'Phòng chiếu chưa có sơ đồ ghế');
    const pricedTypes = new Set(
      rules.filter((rule) => rule.format === input.format).map((rule) => rule.seat_type)
    );
    const missing = [...new Set(seats.map((seat) => seat.seat_type))].filter(
      (type) => !pricedTypes.has(type)
    );
    if (missing.length)
      throw new HttpError(422, `Chưa cấu hình bảng giá cho loại ghế: ${missing.join(', ')}`);
    return { movie, room, rules };
  }

  return {
    list(query, options) {
      return showtimesRepo.list(query, options);
    },
    async getById(id) {
      const showtime = await showtimesRepo.findById(id);
      if (!showtime) throw new HttpError(404, 'Không tìm thấy suất chiếu');
      return showtime;
    },
    async create(input) {
      const { movie, room, rules } = await validateSchedule(input);
      try {
        return await showtimesRepo.create({
          ...input,
          movieTitle: movie.title,
          roomName: room.name,
          cinemaName: room.cinema_name,
          pricingRules: rules,
        });
      } catch (error) {
        if (error?.code === '23505')
          throw new HttpError(409, 'Không thể tạo suất chiếu do dữ liệu đã tồn tại');
        throw error;
      }
    },
    async update(id, input) {
      const current = await this.getById(id);
      if (current.status !== 'scheduled')
        throw new HttpError(409, 'Chỉ được sửa suất chiếu đang ở trạng thái scheduled');
      if ((await showtimesRepo.hasBookings(id)) || (await showtimesRepo.hasActiveHolds(id))) {
        throw new HttpError(409, 'Không thể sửa suất chiếu đã có đặt chỗ hoặc ghế đang được giữ');
      }
      const { movie, room, rules } = await validateSchedule(input);
      const updated = await showtimesRepo.update(id, {
        ...input,
        movieTitle: movie.title,
        roomName: room.name,
        cinemaName: room.cinema_name,
        pricingRules: rules,
      });
      return updated;
    },
    async changeStatus(id, status) {
      const current = await this.getById(id);
      if (current.status !== status && !transitions[current.status].includes(status)) {
        throw new HttpError(409, `Không thể chuyển suất chiếu từ ${current.status} sang ${status}`);
      }
      if (
        status === 'cancelled' &&
        ((await showtimesRepo.hasBookings(id)) || (await showtimesRepo.hasActiveHolds(id)))
      ) {
        throw new HttpError(409, 'Không thể hủy suất chiếu đã có đặt chỗ hoặc ghế đang được giữ');
      }
      return showtimesRepo.updateStatus(id, status);
    },
    async cancel(id) {
      await this.changeStatus(id, 'cancelled');
    },
  };
}
