import { Router } from 'express';
import { reportsQuerySchema } from '@cinema/shared';
import { authenticate } from '../../middlewares/authenticate.js';
import { authorize, scopeToCinema } from '../../middlewares/authorize.js';
import { noStore } from '../../middlewares/security.js';
import { validate } from '../../middlewares/validate.js';
import { createReportsController } from './reports.controller.js';
import { createReportsService } from './reports.service.js';

export function createReportsRouter({ reportsRepo }) {
  const router = Router();
  const reportsService = createReportsService({ reportsRepo });
  const controller = createReportsController({ reportsService });

  router.use(
    authenticate,
    authorize('admin', 'manager'),
    validate({ query: reportsQuerySchema }),
    scopeToCinema((req) => req.validated.query.cinemaId),
    noStore
  );

  router.get('/overview', controller.getOverview);
  router.get('/revenue', controller.getRevenue);
  router.get('/occupancy', controller.getOccupancy);

  return router;
}
