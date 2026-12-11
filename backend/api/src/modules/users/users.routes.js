import { Router } from 'express';
import {
  createUserSchema,
  listUsersQuerySchema,
  updateUserSchema,
  userIdParamSchema,
} from '@cinema/shared';
import { authenticate } from '../../middlewares/authenticate.js';
import { authorize } from '../../middlewares/authorize.js';
import { noStore } from '../../middlewares/security.js';
import { validate } from '../../middlewares/validate.js';
import { createUsersController } from './users.controller.js';
import { createUsersService } from './users.service.js';

export function createUsersRouter({ usersRepo }) {
  const router = Router();
  const usersService = createUsersService({ usersRepo });
  const controller = createUsersController({ usersService });

  router.use(authenticate, authorize('admin'), noStore);

  router.get('/', validate({ query: listUsersQuerySchema }), controller.listUsers);
  router.post('/', validate({ body: createUserSchema }), controller.createUser);
  router.get('/:id', validate({ params: userIdParamSchema }), controller.getUserById);
  router.patch(
    '/:id',
    validate({ params: userIdParamSchema, body: updateUserSchema }),
    controller.updateUser
  );

  return router;
}
