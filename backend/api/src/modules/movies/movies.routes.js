import { Router } from 'express';
import {
  listMoviesQuerySchema,
  listGenresQuerySchema,
  movieIdentifierParamSchema,
  movieIdParamSchema,
  movieInputSchema,
} from '@cinema/shared';
import { authenticate } from '../../middlewares/authenticate.js';
import { authorize } from '../../middlewares/authorize.js';
import { noStore } from '../../middlewares/security.js';
import { validate } from '../../middlewares/validate.js';
import { createMoviesController } from './movies.controller.js';
import { createMoviesService } from './movies.service.js';

export function createPublicMoviesRouter({ moviesRepo }) {
  const router = Router();
  const controller = createMoviesController({ moviesService: createMoviesService({ moviesRepo }) });
  router.get('/', validate({ query: listMoviesQuerySchema }), controller.listPublic);
  router.get(
    '/:identifier',
    validate({ params: movieIdentifierParamSchema }),
    controller.getPublishedByIdentifier
  );
  return router;
}

export function createPublicGenresRouter({ moviesRepo }) {
  const router = Router();
  const controller = createMoviesController({ moviesService: createMoviesService({ moviesRepo }) });
  router.get('/', validate({ query: listGenresQuerySchema }), controller.listGenres);
  return router;
}

export function createAdminMoviesRouter({ moviesRepo }) {
  const router = Router();
  const controller = createMoviesController({ moviesService: createMoviesService({ moviesRepo }) });
  router.use(authenticate, authorize('admin'), noStore);
  router.get('/', validate({ query: listMoviesQuerySchema }), controller.listAdmin);
  router.post('/', validate({ body: movieInputSchema }), controller.create);
  router.get('/:id', validate({ params: movieIdParamSchema }), controller.getById);
  router.put(
    '/:id',
    validate({ params: movieIdParamSchema, body: movieInputSchema }),
    controller.update
  );
  router.delete('/:id', validate({ params: movieIdParamSchema }), controller.archive);
  return router;
}
