import { randomUUID } from 'node:crypto';
import { paymentInput, uuid } from '@cinema/shared';
import { HttpError, validated } from '@cinema/shared/server/http';
import { serviceGuard } from '@cinema/shared/server/service-config';
import { webhookSignature } from '@cinema/shared/server/service-auth';

function view(row) {
  return {
    attemptId: row.attempt_id,
    checkoutId: row.checkout_id,
    amount: row.amount,
    status: row.status,
    settledAt: row.settled_at.toISOString(),
  };
}

export async function settlePayment(db, input, requestId, now = new Date()) {
  return db.transaction(async (trx) => {
    const [created] = await trx('payments')
      .insert({
        attempt_id: input.attemptId,
        checkout_id: input.checkoutId,
        amount: input.amount,
        expires_at: input.expiresAt,
        outcome: input.outcome,
        status: now >= new Date(input.expiresAt) ? 'expired' : input.outcome,
        settled_at: now,
      })
      .onConflict('attempt_id')
      .ignore()
      .returning('*');
    if (created) {
      await trx('payment_outbox').insert({
        event_id: randomUUID(),
        attempt_id: created.attempt_id,
        request_id: requestId,
      });
      return view(created);
    }
    const row = await trx('payments').where('attempt_id', input.attemptId).first();
    if (
      row.checkout_id !== input.checkoutId ||
      row.amount !== input.amount ||
      row.outcome !== input.outcome ||
      row.expires_at.getTime() !== Date.parse(input.expiresAt)
    ) {
      throw new HttpError(409, 'Yêu cầu thanh toán bị xung đột');
    }
    return view(row);
  });
}

export function mountPayments(app, { db, key, publicKey, demo }) {
  const authorize = (scope) => serviceGuard({ key, publicKey, audience: 'payment', scope });
  app.post('/internal/v1/payments', authorize('payments:write'), async (req, res) => {
    if (!demo) throw new HttpError(503, 'Thanh toán giả lập chưa được bật');
    const result = await settlePayment(db, validated(paymentInput, req.body), req.id);
    res.json({ data: result });
  });
  app.get('/internal/v1/payments/:attemptId', authorize('payments:read'), async (req, res) => {
    const row = await db('payments')
      .where('attempt_id', validated(uuid, req.params.attemptId))
      .first();
    if (!row) throw new HttpError(404, 'Không tìm thấy giao dịch');
    res.json({ data: view(row) });
  });
}

export async function deliverPaymentEvent(db, { apiUrl, webhookSecret }) {
  if (!apiUrl || !webhookSecret) return;
  await db.transaction(async (trx) => {
    const pending = await trx('payment_outbox')
      .whereNull('delivered_at')
      .where('next_attempt_at', '<=', trx.fn.now())
      .orderBy('next_attempt_at')
      .forUpdate()
      .skipLocked()
      .first();
    if (!pending) return;
    const row = await trx('payments').where('attempt_id', pending.attempt_id).first();
    const body = JSON.stringify({ ...view(row), eventId: pending.event_id });
    const timestamp = String(Math.floor(Date.now() / 1000));
    let delivered = false;
    try {
      const response = await fetch(new URL('/internal/v1/webhooks/payment', apiUrl), {
        method: 'POST',
        body,
        redirect: 'error',
        signal: AbortSignal.timeout(3000),
        headers: {
          'content-type': 'application/json',
          'x-webhook-timestamp': timestamp,
          'x-webhook-signature': webhookSignature(webhookSecret, timestamp, body),
          'x-request-id': pending.request_id,
        },
      });
      delivered = response.ok;
      await response.body?.cancel();
    } catch {
      // A timeout leaves the event in the outbox with its original event ID.
    }
    await trx('payment_outbox')
      .where('event_id', pending.event_id)
      .update(
        delivered
          ? { delivered_at: trx.fn.now() }
          : { next_attempt_at: new Date(Date.now() + 5000) }
      );
  });
}
