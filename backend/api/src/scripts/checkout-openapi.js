import { z } from 'zod';
import {
  bookingLookup,
  bookingView,
  checkoutInput,
  checkoutView,
  concession,
  concessionInput,
  contact,
  holdDetails,
  pagination,
  paymentEvent,
  paymentInput,
  paymentResult,
  startPayment,
  ticketEvent,
  uuid,
} from '@cinema/shared';

const json = (schema) => ({ 'application/json': { schema } });
const success = (schema, description = 'Success') => ({
  description,
  content: json(z.object({ data: schema })),
});
const body = (schema) => ({ required: true, content: json(schema) });
const params = (name) => z.object({ [name]: uuid });
const problemDetails = z.object({
  type: z.string(),
  title: z.string(),
  status: z.number().int(),
  errors: z.array(z.object({ field: z.string(), message: z.string() })).optional(),
});
const problem = { $ref: '#/components/responses/Problem' };
const noContent = { description: 'Accepted without a response body' };
const list = {
  description: 'Paginated concessions',
  content: json(
    z.object({
      data: z.array(concession),
      meta: z.object({ page: z.number(), pageSize: z.number(), total: z.number() }),
    })
  ),
};
const admin = [{ userToken: [] }];
const ownership = [{ userToken: [] }, { guestSession: [] }];
const services = [{ serviceToken: [], serviceApiKey: [] }];

export function registerCheckoutOpenApi(registry) {
  registry.registerComponent('responses', 'Problem', {
    description: 'Request failed',
    content: {
      'application/problem+json': { schema: { $ref: '#/components/schemas/ProblemDetails' } },
    },
  });
  registry.register('ProblemDetails', problemDetails);
  for (const [name, scheme] of Object.entries({
    userToken: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
    guestSession: { type: 'apiKey', in: 'cookie', name: 'cinema_guest' },
    serviceToken: { type: 'http', scheme: 'bearer', bearerFormat: 'Ed25519 JWT' },
    serviceApiKey: { type: 'apiKey', in: 'header', name: 'x-api-key' },
    webhookSignature: { type: 'apiKey', in: 'header', name: 'x-webhook-signature' },
  }))
    registry.registerComponent('securitySchemes', name, scheme);

  function register(method, path, operationId, summary, options) {
    const { responses, errors = [422, 429], ...rest } = options;
    registry.registerPath({
      method,
      path,
      operationId,
      summary,
      responses: { ...Object.fromEntries(errors.map((status) => [status, problem])), ...responses },
      ...rest,
    });
  }
  const concessions = '/api/v1/admin/concessions';
  const item = concessions + '/{id}';
  register('get', '/api/v1/concessions', 'listConcessions', 'List active concessions', {
    security: [],
    request: { query: pagination },
    responses: { 200: list },
  });
  register('get', concessions, 'listManagedConcessions', 'List concessions for administrators', {
    security: admin,
    request: { query: pagination },
    responses: { 200: list },
    errors: [401, 403, 422, 429],
  });
  register('post', concessions, 'createConcession', 'Create a concession', {
    security: admin,
    request: { body: body(concessionInput) },
    responses: { 201: success(concession) },
    errors: [401, 403, 413, 422, 429],
  });
  register('get', item, 'getManagedConcession', 'Get a concession for administrators', {
    security: admin,
    request: { params: params('id') },
    responses: { 200: success(concession) },
    errors: [401, 403, 404, 422, 429],
  });
  register('put', item, 'updateConcession', 'Replace a concession', {
    security: admin,
    request: { params: params('id'), body: body(concessionInput) },
    responses: { 200: success(concession) },
    errors: [401, 403, 404, 413, 422, 429],
  });
  register('delete', item, 'disableConcession', 'Stop selling a concession', {
    security: admin,
    request: { params: params('id') },
    responses: { 204: noContent },
    errors: [401, 403, 404, 422, 429],
  });
  const checkouts = '/api/v1/checkouts';
  const sameOrigin = z.object({ origin: z.url() });
  register(
    'get',
    '/api/v1/checkout-holds/{id}',
    'getCheckoutHold',
    'Get the seats and price for checkout',
    {
      security: ownership,
      request: { params: params('id') },
      errors: [401, 404, 422, 429, 503],
      responses: {
        200: {
          description: 'Hold and optional account contact',
          content: json(
            z.object({
              data: holdDetails,
              contact: contact.nullable(),
            })
          ),
        },
      },
    }
  );
  register(
    'post',
    checkouts,
    'createCheckout',
    'Create a checkout with a server-calculated total',
    {
      security: ownership,
      request: { headers: sameOrigin, body: body(checkoutInput) },
      responses: { 201: success(checkoutView) },
      errors: [401, 403, 404, 409, 413, 422, 429, 503],
    }
  );
  register(
    'get',
    checkouts + '/{id}',
    'getCheckout',
    'Get checkout and payment status for its owner',
    {
      security: ownership,
      request: { params: params('id') },
      responses: { 200: success(checkoutView) },
      errors: [401, 404, 422, 429],
    }
  );
  register(
    'post',
    checkouts + '/{id}/payment',
    'startCheckoutPayment',
    'Queue the simulated payment',
    {
      security: ownership,
      request: { headers: sameOrigin, params: params('id'), body: body(startPayment) },
      responses: { 200: success(checkoutView), 202: success(checkoutView, 'Payment queued') },
      errors: [401, 403, 404, 409, 413, 422, 429, 503],
    }
  );
  register('post', '/api/v1/bookings/lookup', 'lookupBooking', 'Look up a ticket by booking code', {
    security: [{ userToken: [] }, { guestSession: [] }, { guestToken: [] }, {}],
    request: {
      headers: z.object({ 'x-guest-token': z.string().optional() }),
      body: body(bookingLookup),
    },
    responses: { 200: success(bookingView, 'Ticket details and cancellation for eligible owners') },
    errors: [401, 404, 413, 422, 429, 503],
  });
  const paymentServer = [{ url: 'http://payment:4001', description: 'Internal payment service' }];
  register(
    'post',
    '/internal/v1/payments',
    'settlePayment',
    'Settle a simulated payment once per attempt',
    {
      security: services,
      servers: paymentServer,
      request: { body: body(paymentInput) },
      responses: { 200: success(paymentResult) },
      errors: [401, 409, 413, 422, 429, 503],
    }
  );
  register(
    'get',
    '/internal/v1/payments/{attemptId}',
    'getPayment',
    'Read a payment by attempt identifier',
    {
      security: services,
      servers: paymentServer,
      request: { params: params('attemptId') },
      responses: { 200: success(paymentResult) },
      errors: [401, 404, 422, 429],
    }
  );
  register(
    'post',
    '/internal/v1/webhooks/payment',
    'receivePaymentWebhook',
    'Apply a signed payment event',
    {
      security: [{ webhookSignature: [] }],
      request: {
        body: body(paymentEvent),
        headers: z.object({ 'x-webhook-timestamp': z.string().regex(/^\d{10}$/) }),
      },
      responses: { 204: noContent },
      errors: [400, 401, 409, 413, 415, 422, 429],
    }
  );
  register(
    'post',
    '/internal/v1/tickets',
    'acceptTicketDelivery',
    'Accept an idempotent ticket delivery request',
    {
      security: services,
      servers: [{ url: 'http://notification:4002', description: 'Internal notification service' }],
      request: { body: body(ticketEvent) },
      responses: { 202: success(z.object({ accepted: z.literal(true) })) },
      errors: [401, 413, 422, 429, 503],
    }
  );
}
