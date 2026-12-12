export function createReportsController({ reportsService }) {
  return {
    async getOverview(req, res, next) {
      try {
        const result = await reportsService.getOverview(req.validated.query, req.scopedCinemaId);
        return res.status(200).json(result);
      } catch (err) {
        return next(err);
      }
    },

    async getRevenue(req, res, next) {
      try {
        const result = await reportsService.getRevenue(req.validated.query, req.scopedCinemaId);
        return res.status(200).json(result);
      } catch (err) {
        return next(err);
      }
    },

    async getOccupancy(req, res, next) {
      try {
        const result = await reportsService.getOccupancy(req.validated.query, req.scopedCinemaId);
        return res.status(200).json(result);
      } catch (err) {
        return next(err);
      }
    },
  };
}
