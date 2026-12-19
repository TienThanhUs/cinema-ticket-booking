import { HttpError } from '@cinema/shared/server/http';

function mapDatabaseError(error) {
  if (error?.code === '23505') return new HttpError(409, 'Slug phim đã được sử dụng');
  if (error?.code === '23503') return new HttpError(422, 'Một hoặc nhiều thể loại không tồn tại');
  return error;
}

export function createMoviesService({ moviesRepo }) {
  return {
    listGenres(query) {
      return moviesRepo.listGenres(query);
    },

    listPublic(query) {
      return moviesRepo.list(query, { publicOnly: true });
    },

    async getPublishedByIdentifier(identifier) {
      const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        identifier
      );
      const movie = isUuid ? await moviesRepo.findPublishedById(identifier) : null;
      const foundMovie = movie ?? (await moviesRepo.findPublishedBySlug(identifier));
      if (!foundMovie) throw new HttpError(404, 'Không tìm thấy phim');
      return foundMovie;
    },

    listAdmin(query) {
      return moviesRepo.list(query);
    },

    async getById(id) {
      const movie = await moviesRepo.findById(id);
      if (!movie) throw new HttpError(404, 'Không tìm thấy phim');
      return movie;
    },

    async create(input) {
      try {
        return await moviesRepo.create(input);
      } catch (error) {
        throw mapDatabaseError(error);
      }
    },

    async update(id, input) {
      try {
        const movie = await moviesRepo.update(id, input);
        if (!movie) throw new HttpError(404, 'Không tìm thấy phim');
        return movie;
      } catch (error) {
        throw mapDatabaseError(error);
      }
    },

    async archive(id) {
      const archived = await moviesRepo.archive(id);
      if (!archived) throw new HttpError(404, 'Không tìm thấy phim');
    },
  };
}
