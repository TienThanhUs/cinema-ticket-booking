import { Router } from 'express';
import {
  listShowtimesQuerySchema,
  showtimeIdParamSchema,
  showtimeInputSchema,
  updateShowtimeStatusSchema,
} from '@cinema/shared';
import { authenticate } from '../../middlewares/authenticate.js';
import { authorize, scopeToCinema } from '../../middlewares/authorize.js';
import { noStore } from '../../middlewares/security.js';
import { validate } from '../../middlewares/validate.js';
import { createShowtimesController } from './showtimes.controller.js';
import { createShowtimesService } from './showtimes.service.js';

export function createPublicShowtimesRouter({ showtimesRepo }) {
  const router = Router();
  const controller = createShowtimesController({
    showtimesService: createShowtimesService({ showtimesRepo }),
  });
  router.get('/', validate({ query: listShowtimesQuerySchema }), (req, res, next) => {
    req.publicOnly = true;
    return controller.list(req, res, next);
  });
  return router;
}

export function createAdminShowtimesRouter({ showtimesRepo }) {
  const router = Router();
  const controller = createShowtimesController({
    showtimesService: createShowtimesService({ showtimesRepo }),
  });
  router.use(authenticate, authorize('admin', 'manager'), noStore);
  router.get('/', scopeToCinema(), validate({ query: listShowtimesQuerySchema }), controller.list);
  router.post(
    '/',
    scopeToCinema((req) => req.body?.cinemaId),
    validate({ body: showtimeInputSchema }),
    controller.create
  );
  router.get(
    '/:id',
    validate({ params: showtimeIdParamSchema }),
    scopeToCinema((req) => showtimesRepo.cinemaIdForShowtime(req.validated.params.id)),
    controller.getById
  );
  router.put(
    '/:id',
    validate({ params: showtimeIdParamSchema, body: showtimeInputSchema }),
    scopeToCinema(async (req) => {
      const originalCinemaId = await showtimesRepo.cinemaIdForShowtime(req.validated.params.id);
      return originalCinemaId !== req.user.cinemaId
        ? originalCinemaId
        : req.validated.body.cinemaId;
    }),
    controller.update
  );
  router.patch(
    '/:id/status',
    validate({ params: showtimeIdParamSchema, body: updateShowtimeStatusSchema }),
    scopeToCinema((req) => showtimesRepo.cinemaIdForShowtime(req.validated.params.id)),
    controller.changeStatus
  );
  router.delete(
    '/:id',
    validate({ params: showtimeIdParamSchema }),
    scopeToCinema((req) => showtimesRepo.cinemaIdForShowtime(req.validated.params.id)),
    controller.cancel
  );
  return router;
}
