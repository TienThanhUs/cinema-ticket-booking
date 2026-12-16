export function createCinemasController({ cinemasService }) {
  return {
    async listPublic(req, res, next) {
      try {
        const result = await cinemasService.listPublic(req.validated.query);
        return res.status(200).json({ data: result.items, meta: result.meta });
      } catch (error) {
        return next(error);
      }
    },
    async listAdmin(req, res, next) {
      try {
        const result = await cinemasService.listAdmin(req.validated.query);
        return res.status(200).json({ data: result.items, meta: result.meta });
      } catch (error) {
        return next(error);
      }
    },
    async getById(req, res, next) {
      try {
        const cinema = await cinemasService.getById(req.validated.params.id);
        return res.status(200).json({ data: cinema });
      } catch (error) {
        return next(error);
      }
    },
    async create(req, res, next) {
      try {
        const cinema = await cinemasService.create(req.validated.body);
        return res.status(201).json({ data: cinema });
      } catch (error) {
        return next(error);
      }
    },
    async update(req, res, next) {
      try {
        const cinema = await cinemasService.update(req.validated.params.id, req.validated.body);
        return res.status(200).json({ data: cinema });
      } catch (error) {
        return next(error);
      }
    },
    async archive(req, res, next) {
      try {
        await cinemasService.archive(req.validated.params.id);
        return res.status(204).end();
      } catch (error) {
        return next(error);
      }
    },
  };
}
