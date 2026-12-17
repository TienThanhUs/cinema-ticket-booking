export function createRoomsController({ roomsService }) {
  return {
    async list(req, res, next) {
      try {
        const result = await roomsService.list(req.validated.query, {
          cinemaId: req.scopedCinemaId,
        });
        return res.status(200).json({ data: result.items, meta: result.meta });
      } catch (error) {
        return next(error);
      }
    },
    async getById(req, res, next) {
      try {
        const room = await roomsService.getById(req.validated.params.id);
        return res.status(200).json({ data: room });
      } catch (error) {
        return next(error);
      }
    },
    async create(req, res, next) {
      try {
        const room = await roomsService.create(req.validated.body);
        return res.status(201).json({ data: room });
      } catch (error) {
        return next(error);
      }
    },
    async update(req, res, next) {
      try {
        const room = await roomsService.update(req.validated.params.id, req.validated.body);
        return res.status(200).json({ data: room });
      } catch (error) {
        return next(error);
      }
    },
    async archive(req, res, next) {
      try {
        await roomsService.archive(req.validated.params.id);
        return res.status(204).end();
      } catch (error) {
        return next(error);
      }
    },
  };
}
