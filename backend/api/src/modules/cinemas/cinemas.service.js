import { HttpError } from '@cinema/shared/server/http';

export function createCinemasService({ cinemasRepo }) {
  return {
    listPublic(query) {
      return cinemasRepo.list(query, { activeOnly: true });
    },

    listAdmin(query) {
      return cinemasRepo.list(query);
    },

    async getById(id) {
      const cinema = await cinemasRepo.findById(id);
      if (!cinema) throw new HttpError(404, 'Không tìm thấy cụm rạp');
      return cinema;
    },

    async create(input) {
      try {
        return await cinemasRepo.create(input);
      } catch (error) {
        if (error?.code === '23505') throw new HttpError(409, 'Slug cụm rạp đã được sử dụng');
        throw error;
      }
    },

    async update(id, input) {
      try {
        const cinema = await cinemasRepo.update(id, input);
        if (!cinema) throw new HttpError(404, 'Không tìm thấy cụm rạp');
        return cinema;
      } catch (error) {
        if (error?.code === '23505') throw new HttpError(409, 'Slug cụm rạp đã được sử dụng');
        throw error;
      }
    },

    async archive(id) {
      if (!(await cinemasRepo.archive(id))) throw new HttpError(404, 'Không tìm thấy cụm rạp');
    },
  };
}
