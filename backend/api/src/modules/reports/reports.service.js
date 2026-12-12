export function createReportsService({ reportsRepo }) {
  function resolveFilters(query, scopedCinemaId) {
    return {
      from: query.from,
      to: query.to,
      groupBy: query.groupBy || 'day',
      cinemaId: scopedCinemaId || query.cinemaId,
      movieId: query.movieId,
    };
  }

  return {
    async getOverview(query, scopedCinemaId) {
      const filters = resolveFilters(query, scopedCinemaId);
      const report = await reportsRepo.getAggregatedReport(filters);
      return {
        data: {
          ...report.overview,
          topMovies: report.byMovie.slice(0, 5),
          topCinemas: report.byCinema.slice(0, 5),
        },
        meta: {
          filters,
          source: report.source,
        },
      };
    },

    async getRevenue(query, scopedCinemaId) {
      const filters = resolveFilters(query, scopedCinemaId);
      const report = await reportsRepo.getAggregatedReport(filters);
      return {
        data: {
          series: report.series,
          byMovie: report.byMovie,
          byCinema: report.byCinema,
        },
        meta: {
          filters,
          source: report.source,
        },
      };
    },

    async getOccupancy(query, scopedCinemaId) {
      const filters = resolveFilters(query, scopedCinemaId);
      const report = await reportsRepo.getAggregatedReport(filters);
      return {
        data: {
          averageOccupancyRate: report.overview.averageOccupancyRate,
          byCinema: report.byCinema,
          byMovie: report.byMovie,
        },
        meta: {
          filters,
          source: report.source,
        },
      };
    },
  };
}
