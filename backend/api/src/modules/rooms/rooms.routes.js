import { Router } from 'express';
import { listRoomsQuerySchema, roomIdParamSchema, roomInputSchema } from '@cinema/shared';
import { authenticate } from '../../middlewares/authenticate.js';
import { authorize, scopeToCinema } from '../../middlewares/authorize.js';
import { noStore } from '../../middlewares/security.js';
import { validate } from '../../middlewares/validate.js';
import { createRoomsController } from './rooms.controller.js';
import { createRoomsService } from './rooms.service.js';

export function createAdminRoomsRouter({ roomsRepo }) {
  const router = Router();
  const controller = createRoomsController({ roomsService: createRoomsService({ roomsRepo }) });
  router.use(authenticate, noStore);
  router.get(
    '/',
    authorize('admin', 'manager'),
    scopeToCinema(),
    validate({ query: listRoomsQuerySchema }),
    controller.list
  );
  router.use(authorize('admin'));
  router.post('/', validate({ body: roomInputSchema }), controller.create);
  router.get('/:id', validate({ params: roomIdParamSchema }), controller.getById);
  router.put(
    '/:id',
    validate({ params: roomIdParamSchema, body: roomInputSchema }),
    controller.update
  );
  router.delete('/:id', validate({ params: roomIdParamSchema }), controller.archive);
  return router;
}
