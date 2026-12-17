export function createShowtimesController({ showtimesService }) {
  return {
    async list(req, res, next) {
      try {
        const result = await showtimesService.list(req.validated.query, {
          cinemaId: req.scopedCinemaId,
          publicOnly: req.publicOnly === true,
        });
        return res.status(200).json({ data: result.items, meta: result.meta });
      } catch (error) {
        return next(error);
      }
    },
    async getById(req, res, next) {
      try {
        return res
          .status(200)
          .json({ data: await showtimesService.getById(req.validated.params.id) });
      } catch (error) {
        return next(error);
      }
    },
    async create(req, res, next) {
      try {
        return res.status(201).json({ data: await showtimesService.create(req.validated.body) });
      } catch (error) {
        return next(error);
      }
    },
    async update(req, res, next) {
      try {
        return res
          .status(200)
          .json({
            data: await showtimesService.update(req.validated.params.id, req.validated.body),
          });
      } catch (error) {
        return next(error);
      }
    },
    async changeStatus(req, res, next) {
      try {
        return res
          .status(200)
          .json({
            data: await showtimesService.changeStatus(
              req.validated.params.id,
              req.validated.body.status
            ),
          });
      } catch (error) {
        return next(error);
      }
    },
    async cancel(req, res, next) {
      try {
        await showtimesService.cancel(req.validated.params.id);
        return res.status(204).end();
      } catch (error) {
        return next(error);
      }
    },
  };
}
