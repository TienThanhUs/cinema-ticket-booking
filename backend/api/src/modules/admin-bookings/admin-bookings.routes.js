import { Router } from 'express';
import {
  adminBookingIdParamSchema,
  adminCancelBookingInputSchema,
  listAdminBookingsQuerySchema,
} from '@cinema/shared';
import { authenticate } from '../../middlewares/authenticate.js';
import { authorize, scopeToCinema } from '../../middlewares/authorize.js';
import { noStore } from '../../middlewares/security.js';
import { validate } from '../../middlewares/validate.js';
import { createAdminBookingsController } from './admin-bookings.controller.js';
import { createAdminBookingsService } from './admin-bookings.service.js';

export function createAdminBookingsRouter({ adminBookingsRepo }) {
  const router = Router();
  const controller = createAdminBookingsController({
    adminBookingsService: createAdminBookingsService({ adminBookingsRepo }),
  });

  router.use(authenticate, authorize('admin', 'manager'), noStore);

  router.get(
    '/',
    validate({ query: listAdminBookingsQuerySchema }),
    scopeToCinema((req) => req.validated.query.cinemaId),
    controller.list
  );

  router.get(
    '/:id',
    validate({ params: adminBookingIdParamSchema }),
    scopeToCinema((req) => adminBookingsRepo.cinemaIdForBooking(req.validated.params.id)),
    controller.getById
  );

  router.post(
    '/:id/cancel',
    validate({ params: adminBookingIdParamSchema, body: adminCancelBookingInputSchema }),
    scopeToCinema((req) => adminBookingsRepo.cinemaIdForBooking(req.validated.params.id)),
    controller.cancel
  );

  return router;
}
