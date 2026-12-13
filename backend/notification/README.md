# Notification service

`POST /internal/v1/tickets` requires the notification API key and an API-issued Ed25519 token with audience `notification` and scope `tickets:send`. The schema is `ticketEvent` from `@cinema/shared`.

Supply `acceptTicket(event, { requestId })` from the notification team's module through `INTEGRATION_MODULE` or `createApp()`. Persist and deduplicate acceptance by `eventId` in the notification database. Return once the work is durably accepted. The route responds with 202. Delivery, QR generation and email templates belong to this module. The checkout test overlay provides a Mailpit-only fixture.

`GET /readyz` checks the service's own database. `GET /health` and `GET /healthz` provide liveness.
