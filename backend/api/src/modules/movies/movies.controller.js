export function createMoviesController({ moviesService }) {
  return {
    async listGenres(req, res, next) {
      try {
        const result = await moviesService.listGenres(req.validated.query);
        return res.status(200).json({ data: result.items, meta: result.meta });
      } catch (error) {
        return next(error);
      }
    },

    async listPublic(req, res, next) {
      try {
        const { items, meta } = await moviesService.listPublic(req.validated.query);
        return res.status(200).json({ data: items, meta });
      } catch (error) {
        return next(error);
      }
    },

    async getPublishedByIdentifier(req, res, next) {
      try {
        const movie = await moviesService.getPublishedByIdentifier(req.validated.params.identifier);
        return res.status(200).json({ data: movie });
      } catch (error) {
        return next(error);
      }
    },

    async listAdmin(req, res, next) {
      try {
        const { items, meta } = await moviesService.listAdmin(req.validated.query);
        return res.status(200).json({ data: items, meta });
      } catch (error) {
        return next(error);
      }
    },

    async getById(req, res, next) {
      try {
        const movie = await moviesService.getById(req.validated.params.id);
        return res.status(200).json({ data: movie });
      } catch (error) {
        return next(error);
      }
    },

    async create(req, res, next) {
      try {
        const movie = await moviesService.create(req.validated.body);
        return res.status(201).json({ data: movie });
      } catch (error) {
        return next(error);
      }
    },

    async update(req, res, next) {
      try {
        const movie = await moviesService.update(req.validated.params.id, req.validated.body);
        return res.status(200).json({ data: movie });
      } catch (error) {
        return next(error);
      }
    },

    async archive(req, res, next) {
      try {
        await moviesService.archive(req.validated.params.id);
        return res.status(204).end();
      } catch (error) {
        return next(error);
      }
    },
  };
}
