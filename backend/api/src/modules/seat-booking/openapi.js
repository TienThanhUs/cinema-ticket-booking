import { z } from 'zod';
import {
  bookingDto,
  bookingHistoryDto,
  bookingHistoryQuery,
  cancelBookingInput,
  checkinInput,
  checkinResultDto,
  cancelBookingResultDto,
  confirmPaymentResultDto,
  createBookingInput,
  createSeatHoldInput,
  releaseSeatHoldDto,
  seatHoldDto,
  seatMapResponseDto,
} from '@cinema/shared';

const uuid = z.uuid();
const json = (schema) => ({ 'application/json': { schema } });
const successRef = (schemaName, description = 'Success') => ({
  description,
  content: json(
    z.object({ data: z.object({}).openapi({ $ref: `#/components/schemas/${schemaName}` }) })
  ),
});
const bodyRef = (schemaName) => ({
  required: true,
  content: json(z.object({}).openapi({ $ref: `#/components/schemas/${schemaName}` })),
});
const problem = { $ref: '#/components/responses/Problem' };

export function registerSeatBookingOpenApi(registry) {
  registry.registerComponent('securitySchemes', 'holdToken', {
    type: 'apiKey',
    in: 'header',
    name: 'x-hold-token',
  });
  registry.registerComponent('securitySchemes', 'guestToken', {
    type: 'apiKey',
    in: 'header',
    name: 'x-guest-token',
  });
  registry.registerComponent('securitySchemes', 'internalServiceApiKey', {
    type: 'apiKey',
    in: 'header',
    name: 'x-service-api-key',
  });

  registry.register('SeatMapResponse', seatMapResponseDto);
  registry.register('CreateSeatHoldInput', createSeatHoldInput);
  registry.register('SeatHold', seatHoldDto);
  registry.register('ReleaseSeatHold', releaseSeatHoldDto);
  registry.register('CreateBookingInput', createBookingInput);
  registry.register('Booking', bookingDto);
  registry.register('CancelBookingInput', cancelBookingInput);
  registry.register('CancelBookingResult', cancelBookingResultDto);
  registry.register('ConfirmPaymentResult', confirmPaymentResultDto);
  registry.register('CheckinInput', checkinInput);
  registry.register('CheckinResult', checkinResultDto);

  registry.registerPath({
    method: 'post',
    path: '/api/v1/checkins',
    operationId: 'checkInBooking',
    summary: 'Check in a paid ticket using its booking code',
    tags: ['Seat Booking'],
    security: [{ userToken: [] }],
    request: { body: bodyRef('CheckinInput') },
    responses: {
      201: successRef('CheckinResult', 'Ticket checked in'),
      401: problem,
      403: problem,
      404: problem,
      409: problem,
      422: problem,
      429: problem,
    },
  });

  registry.registerPath({
    method: 'get',
    path: '/api/v1/showtimes/{showtimeId}/seats',
    operationId: 'getShowtimeSeatMap',
    summary: 'Get seat map and live seat statuses for a showtime',
    tags: ['Seat Booking'],
    security: [],
    request: { params: z.object({ showtimeId: uuid }) },
    responses: {
      200: successRef('SeatMapResponse', 'Showtime seat map'),
      404: problem,
      422: problem,
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/api/v1/seat-holds',
    operationId: 'createSeatHold',
    summary:
      'Hold seats with TTL (replaces existing active hold on same showtime if X-Hold-Token or same user)',
    tags: ['Seat Booking'],
    security: [{ userToken: [] }, { holdToken: [] }, {}],
    request: {
      headers: z.object({ 'x-hold-token': z.string().optional() }),
      body: bodyRef('CreateSeatHoldInput'),
    },
    responses: {
      201: successRef('SeatHold', 'Seat hold created'),
      401: problem,
      404: problem,
      409: problem,
      422: problem,
      429: problem,
    },
  });

  registry.registerPath({
    method: 'delete',
    path: '/api/v1/seat-holds/{holdId}',
    operationId: 'releaseSeatHold',
    summary: 'Release an active seat hold',
    tags: ['Seat Booking'],
    security: [{ userToken: [] }, { holdToken: [] }],
    request: {
      params: z.object({ holdId: uuid }),
      headers: z.object({ 'x-hold-token': z.string().optional() }),
    },
    responses: {
      200: successRef('ReleaseSeatHold', 'Seat hold released'),
      401: problem,
      404: problem,
      409: problem,
      422: problem,
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/api/v1/bookings',
    operationId: 'createBooking',
    summary: 'Create a pending booking from a valid seat hold',
    tags: ['Seat Booking'],
    security: [{ userToken: [] }, { holdToken: [] }],
    request: {
      headers: z.object({ 'x-hold-token': z.string().optional() }),
      body: bodyRef('CreateBookingInput'),
    },
    responses: {
      201: successRef('Booking', 'Booking created'),
      401: problem,
      404: problem,
      409: problem,
      422: problem,
    },
  });

  registry.registerPath({
    method: 'get',
    path: '/api/v1/bookings/me',
    operationId: 'getMyBookingHistory',
    summary: 'List the authenticated customer’s bookings, newest first',
    tags: ['Seat Booking'],
    security: [{ bearerAuth: [] }],
    request: { query: bookingHistoryQuery },
    responses: {
      200: {
        description: 'Paginated booking history',
        headers: {
          'Cache-Control': { schema: { type: 'string', enum: ['no-store'] } },
        },
        content: json(bookingHistoryDto),
      },
      401: problem,
      403: problem,
      422: problem,
      429: problem,
    },
  });

  registry.registerPath({
    method: 'get',
    path: '/api/v1/bookings/{id}',
    operationId: 'getBookingById',
    summary: 'Get booking details (owner only; returns 404 for other users)',
    tags: ['Seat Booking'],
    security: [{ userToken: [] }, { guestToken: [] }],
    request: {
      params: z.object({ id: uuid }),
      headers: z.object({ 'x-guest-token': z.string().optional() }),
    },
    responses: {
      200: successRef('Booking', 'Booking details'),
      401: problem,
      404: problem,
      422: problem,
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/api/v1/bookings/{id}/cancel',
    operationId: 'cancelBooking',
    summary: 'Cancel a booking within the cancellation cutoff policy and release seats',
    description: 'Cookie-based guest cancellation requires an allowed Origin.',
    tags: ['Seat Booking'],
    security: [{ userToken: [] }, { guestToken: [] }, { guestSession: [] }],
    request: {
      params: z.object({ id: uuid }),
      headers: z.object({ 'x-guest-token': z.string().optional(), origin: z.url().optional() }),
      body: {
        required: false,
        content: json(z.object({}).openapi({ $ref: '#/components/schemas/CancelBookingInput' })),
      },
    },
    responses: {
      200: successRef('CancelBookingResult', 'Booking cancelled'),
      401: problem,
      403: problem,
      404: problem,
      409: problem,
      422: problem,
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/api/v1/internal/bookings/{id}/confirm-payment',
    operationId: 'confirmBookingPayment',
    summary: 'Internal endpoint for payment service to confirm booking payment (idempotent)',
    tags: ['Seat Booking Internal'],
    security: [{ internalServiceApiKey: [] }],
    request: {
      params: z.object({ id: uuid }),
    },
    responses: {
      200: successRef('ConfirmPaymentResult', 'Booking paid'),
      401: problem,
      404: problem,
      409: problem,
      422: problem,
    },
  });
}
