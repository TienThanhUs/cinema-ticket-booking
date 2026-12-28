export function createAdminBookingsController({ adminBookingsService }) {
  return {
    async list(req, res, next) {
      try {
        const result = await adminBookingsService.list(req.validated.query, {
          cinemaId: req.scopedCinemaId,
        });
        return res.status(200).json({ data: result.items, meta: result.meta });
      } catch (error) {
        return next(error);
      }
    },

    async getById(req, res, next) {
      try {
        const booking = await adminBookingsService.getById(req.validated.params.id);
        return res.status(200).json({ data: booking });
      } catch (error) {
        return next(error);
      }
    },

    async cancel(req, res, next) {
      try {
        const result = await adminBookingsService.cancel(req.validated.params.id, {
          reason: req.validated.body?.reason,
        });
        return res.status(200).json({ data: result });
      } catch (error) {
        return next(error);
      }
    },
  };
}
