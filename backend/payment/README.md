# Payment service

Standalone Express service for simulated payments. It uses its own PostgreSQL database and role. The SPA talks to the booking API.

- `POST /internal/v1/payments` settles one attempt for a checkout. `GET /internal/v1/payments/:attemptId` supports reconciliation when a response is lost. Both endpoints require an API key and an Ed25519 JWT.
- The transaction creates a row in `payments` and a corresponding row in `payment_outbox`. A retry keeps the original result and settlement time. Conflicting input returns 409. Amounts are integral VND.
- The outbox worker posts a signed event to the API. It retries with the original event ID and a fresh signature when the API is unavailable. The API checks HMAC-SHA256 over `timestamp + "." + rawBody` and rejects timestamps outside the five-minute window.

| Table            | Key columns                                                                                      |
| ---------------- | ------------------------------------------------------------------------------------------------ |
| `payments`       | `attempt_id` (PK), `checkout_id` (unique), amount, outcome, status, expires_at, settled_at       |
| `payment_outbox` | `event_id` (PK), `attempt_id` (unique FK to payments), request_id, next_attempt_at, delivered_at |

```mermaid
erDiagram
    payments ||--|| payment_outbox : creates
    payments {
        uuid attempt_id PK
        uuid checkout_id UK
        int amount
        string status
        timestamptz settled_at
    }
    payment_outbox {
        uuid event_id PK
        uuid attempt_id FK
        timestamptz delivered_at
    }
```

Run `npm run migrate --workspace=@cinema/payment` before starting a deployed service. Set `PAYMENT_TEST_DATABASE_URL` for the Supertest PostgreSQL suite. See `.env.example` for service configuration.
