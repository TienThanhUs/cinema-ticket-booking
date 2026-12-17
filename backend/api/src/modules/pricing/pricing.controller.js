export function createPricingController({ pricingService }) {
  return {
    async list(req, res, next) {
      try {
        const result = await pricingService.list(req.validated.query, {
          cinemaId: req.scopedCinemaId,
        });
        return res.status(200).json({ data: result.items, meta: result.meta });
      } catch (error) {
        return next(error);
      }
    },
    async create(req, res, next) {
      try {
        return res.status(201).json({ data: await pricingService.create(req.validated.body) });
      } catch (error) {
        return next(error);
      }
    },
    async update(req, res, next) {
      try {
        return res
          .status(200)
          .json({ data: await pricingService.update(req.validated.params.id, req.validated.body) });
      } catch (error) {
        return next(error);
      }
    },
    async remove(req, res, next) {
      try {
        await pricingService.delete(req.validated.params.id);
        return res.status(204).end();
      } catch (error) {
        return next(error);
      }
    },
  };
}
