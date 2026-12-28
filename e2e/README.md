# Compose E2E verification

Run the commands below from the repository root in Bash with Docker Compose, Node.js, and Playwright Chromium. Use a fresh named Compose project for each mode and stop it with `down` before starting the other. Keep the project volumes for audit.

```bash
npm ci
npx playwright install chromium
```

The default loopback ports are frontend `5173`, API `4000`, PostgreSQL `5432`, Mailpit HTTP `8025`, and SMTP `1025`. The notification container uses `mailpit:1025` on the Compose network. Set `E2E_BASE_URL` and `MAILPIT_URL` to the matching local HTTP origins. If the frontend origin changes, set `CORS_ORIGINS` to match.

## Standard real bookings

This mode uses the real booking and notification adapters, the local payment simulator, and Mailpit. Apply the CI request limits through a temporary override scoped to the test project. The local demo credentials come from the repository seeds. The existing signed-in cancellation test requires the customer password explicitly.

```bash
standard_override=$(mktemp)
cat >"$standard_override" <<'YAML'
services:
  api:
    environment:
      RATE_LIMIT_MAX: 5000
      AUTH_RATE_LIMIT_MAX: 500
      INTEGRATION_MODULE: ''
  notification:
    environment:
      INTEGRATION_MODULE: ''
      SMTP_HOST: mailpit
      SMTP_PORT: 1025
YAML

docker compose -p cinema-task17-standard -f docker-compose.yml -f "$standard_override" up -d --build --wait
export E2E_BASE_URL=http://localhost:5173 MAILPIT_URL=http://localhost:8025
export E2E_REAL_BOOKINGS=1
export E2E_CUSTOMER_EMAIL=customer@cinema.vn E2E_CUSTOMER_PASSWORD=Password123
npm run test:e2e --workspace=@cinema/e2e -- --grep-invert '(?<![\w-])checkout\.spec\.js' --retries=0

docker compose -p cinema-task17-standard -f docker-compose.yml -f "$standard_override" down
rm "$standard_override"
```

The filter excludes the eight tests in `checkout.spec.js`. It still selects `customer-checkout.spec.js` and `guest-checkout.spec.js`.

| Task | Test                                                                  | Coverage                                                                                                                                                        |
| ---- | --------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 12   | [Seat hold concurrency](tests/seat-hold-concurrency.spec.js)          | Two independent guest sessions observe an actual hold and release of the same seat.                                                                             |
| 13   | [Customer checkout](tests/customer-checkout.spec.js)                  | Signed-in customer holds seats, pays, and verifies the booking in their own history.                                                                            |
| 14   | [Guest checkout](tests/guest-checkout.spec.js)                        | Guest pays, looks up the masked ticket, and verifies session-bound private access.                                                                              |
| 15   | Customer and guest checkout                                           | Verify the actual Mailpit recipient, subject, and ticket body. Download the QR attachment and compare its SHA-256 with the PNG generated from the booking code. |
| 16   | [Staff check-in and lifecycle](tests/staff-checkin-lifecycle.spec.js) | Staff cinema scope, duplicate check-in rejection, and the manager state transitions with public visibility checks.                                              |

## Checkout overlay

The CI overlay enables the checkout demo and its fixture endpoints, including fixture holds, ticket delivery, and check-in tickets. Run it after taking down the standard stack. Clear the real-bookings opt-in and run the full Playwright suite as CI does.

```bash
unset E2E_REAL_BOOKINGS
docker compose -p cinema-task17-overlay -f docker-compose.yml -f docker-compose.checkout-test.yml up -d --build --wait
export E2E_BASE_URL=http://localhost:5173 MAILPIT_URL=http://localhost:8025
npm run test:e2e --workspace=@cinema/e2e -- --retries=0
docker compose -p cinema-task17-overlay -f docker-compose.yml -f docker-compose.checkout-test.yml down
```

With the opt-in unset, Playwright skips the eight standard-only cases in booking cancellation (2), booking history (1), seat hold concurrency (1), customer checkout (1), guest checkout (1), and staff check-in/lifecycle (2).

## Cleanup and CI checks

Standard tests use generated fixture names and release partial holds, cancel eligible bookings, and deactivate fixture users through the APIs. Cancelled bookings can still protect their showtimes from deletion. Admin cancellation also rejects checked-in tickets, so their paid bookings, check-ins, and reserved seats remain in the isolated standard volumes. The lifecycle test archives the completed show's catalog fixtures and removes its price rule while retaining the terminal showtime row. The overlay retains its disposable demo records in its own volumes.

For the CI workspace tests, provision the three dedicated PostgreSQL `*_test` databases and set `API_TEST_DATABASE_URL`, `PAYMENT_TEST_DATABASE_URL`, `NOTIFICATION_TEST_DATABASE_URL`, and `MAILPIT_TEST_URL` as in the [CI workflow](../.github/workflows/ci.yml). Then run `npm test`, `npm run lint`, `npm run openapi`, `git diff --exit-code -- docs/openapi.yaml`, and `npm run openapi:lint`.

## Task 17 evidence

Local runs at `19d2c45` on Windows with Node.js `24.13.0`. This branch depends on [PR #17](https://github.com/TienThanhUs/cinema-ticket-booking/pull/17) at `350fc78`.

| Run                                  | Passed | Failed | Skipped |
| ------------------------------------ | -----: | -----: | ------: |
| Standard Compose E2E                 |     27 |      0 |       0 |
| Full checkout-overlay E2E            |     27 |      0 |       8 |
| Workspace unit and integration tests |    277 |      0 |       0 |

The E2E runs overlap in the shared tests. The standard run excluded eight overlay-only cases. The workspace total comprises 64 frontend, 149 API, 29 notification, 6 payment, and 29 shared tests. It includes the PostgreSQL and Mailpit integration tests. OpenAPI regeneration left the tracked spec unchanged, and Redocly passed with six warnings. ESLint passed with one existing warning.

Read-only audits found zero active real holds or hold items and zero active generated fixture accounts in either stack. Standard retained one paid check-in with two booked seats. Overlay retained its two demo check-in tickets and six unexpired synthetic holds in the fixture adapter at teardown. Both stacks were stopped and their five volumes each were preserved. Local reports and audit logs are under `e2e/test-results/task17/`.
