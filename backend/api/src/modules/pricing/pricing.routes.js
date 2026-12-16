import { Router } from 'express';
import {
  listPricingRulesQuerySchema,
  pricingRuleIdParamSchema,
  pricingRuleInputSchema,
} from '@cinema/shared';
import { authenticate } from '../../middlewares/authenticate.js';
import { authorize, scopeToCinema } from '../../middlewares/authorize.js';
import { noStore } from '../../middlewares/security.js';
import { validate } from '../../middlewares/validate.js';
import { createPricingController } from './pricing.controller.js';
import { createPricingService } from './pricing.service.js';

export function createAdminPricingRouter({ pricingRepo }) {
  const router = Router();
  const controller = createPricingController({
    pricingService: createPricingService({ pricingRepo }),
  });
  router.use(authenticate, authorize('admin', 'manager'), noStore);
  router.get(
    '/',
    scopeToCinema(),
    validate({ query: listPricingRulesQuerySchema }),
    controller.list
  );
  router.post(
    '/',
    scopeToCinema((req) => req.body?.cinemaId),
    validate({ body: pricingRuleInputSchema }),
    controller.create
  );
  router.put(
    '/:id',
    validate({ params: pricingRuleIdParamSchema, body: pricingRuleInputSchema }),
    scopeToCinema(async (req) => {
      const currentCinemaId = await pricingRepo.cinemaIdForRule(req.validated.params.id);
      return currentCinemaId !== req.user.cinemaId ? currentCinemaId : req.validated.body.cinemaId;
    }),
    controller.update
  );
  router.delete(
    '/:id',
    validate({ params: pricingRuleIdParamSchema }),
    scopeToCinema((req) => pricingRepo.cinemaIdForRule(req.validated.params.id)),
    controller.remove
  );
  return router;
}
