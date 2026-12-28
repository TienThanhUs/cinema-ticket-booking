# Customer booking-history E2E

Run `customer-booking-history.spec.js` with `E2E_REAL_BOOKINGS=1` on a dedicated local stack started with `docker-compose.yml`. Set `E2E_BASE_URL` and `MAILPIT_URL` to that project's published ports. The stack uses the real booking adapter, local payment simulator, and Mailpit SMTP. The checkout-test overlay uses a fixture booking adapter and runs this spec as skipped with the opt-in unset.

The test creates its own verified customers and paid ticket through existing APIs. Cleanup cancels the ticket and deactivates the accounts. The scheduling API retains the cancelled booking and protects its showtime from cancellation, so keep this run on a disposable project with its own database volumes.
