import { HttpError } from '@cinema/shared/server/http';

function mapDatabaseError(error) {
  if (error?.code === '23505') return new HttpError(409, 'Tên phòng đã tồn tại trong cụm rạp này');
  if (error?.code === '23503')
    return new HttpError(409, 'Cụm rạp đang được tham chiếu và không thể thay đổi');
  return error;
}

export function createRoomsService({ roomsRepo }) {
  return {
    list(query, options) {
      return roomsRepo.list(query, options);
    },

    async getById(id) {
      const room = await roomsRepo.findById(id);
      if (!room) throw new HttpError(404, 'Không tìm thấy phòng chiếu');
      return room;
    },

    async create(input) {
      if (!(await roomsRepo.cinemaIsActive(input.cinemaId))) {
        throw new HttpError(422, 'Cụm rạp không tồn tại hoặc đang ngừng hoạt động');
      }
      try {
        return await roomsRepo.create(input);
      } catch (error) {
        throw mapDatabaseError(error);
      }
    },

    async update(id, input) {
      if (input.status === 'active' && !(await roomsRepo.cinemaIsActive(input.cinemaId))) {
        throw new HttpError(422, 'Phòng đang hoạt động phải thuộc cụm rạp đang hoạt động');
      }
      try {
        const room = await roomsRepo.update(id, input);
        if (!room) throw new HttpError(404, 'Không tìm thấy phòng chiếu');
        return room;
      } catch (error) {
        throw mapDatabaseError(error);
      }
    },

    async archive(id) {
      if (!(await roomsRepo.archive(id))) throw new HttpError(404, 'Không tìm thấy phòng chiếu');
    },
  };
}
