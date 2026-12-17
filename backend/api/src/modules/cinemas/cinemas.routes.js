import { Router } from 'express';
import { cinemaIdParamSchema, cinemaInputSchema, listCinemasQuerySchema } from '@cinema/shared';
import { authenticate } from '../../middlewares/authenticate.js';
import { authorize } from '../../middlewares/authorize.js';
import { noStore } from '../../middlewares/security.js';
import { validate } from '../../middlewares/validate.js';
import { createCinemasController } from './cinemas.controller.js';
import { createCinemasService } from './cinemas.service.js';

export function createPublicCinemasRouter({ cinemasRepo }) {
  const router = Router();
  const controller = createCinemasController({
    cinemasService: createCinemasService({ cinemasRepo }),
  });
  router.get('/', validate({ query: listCinemasQuerySchema }), controller.listPublic);
  return router;
}

export function createAdminCinemasRouter({ cinemasRepo }) {
  const router = Router();
  const controller = createCinemasController({
    cinemasService: createCinemasService({ cinemasRepo }),
  });
  router.use(authenticate, authorize('admin'), noStore);
  router.get('/', validate({ query: listCinemasQuerySchema }), controller.listAdmin);
  router.post('/', validate({ body: cinemaInputSchema }), controller.create);
  router.get('/:id', validate({ params: cinemaIdParamSchema }), controller.getById);
  router.put(
    '/:id',
    validate({ params: cinemaIdParamSchema, body: cinemaInputSchema }),
    controller.update
  );
  router.delete('/:id', validate({ params: cinemaIdParamSchema }), controller.archive);
  return router;
}
