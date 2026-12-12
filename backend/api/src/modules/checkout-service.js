import { createHash, randomUUID } from 'node:crypto';
import { holdDetails, paymentResult, bookingLookup, ticketEvent } from '@cinema/shared';
import { HttpError } from '@cinema/shared/server/http';

const hash = (value) => createHash('sha256').update(value).digest('hex');
const unavailable = () => {
  throw new HttpError(503, 'Chức năng đặt chỗ chưa được kết nối');
};
export const unconfiguredBooking = {
  inspectHold: unavailable,
  reserveForPayment: unavailable,
  confirm: unavailable,
  release: unavailable,
  lookup: unavailable,
};

export function checkoutView(row) {
  return {
    id: row.id,
    status: row.status,
    hold: row.hold,
    total: row.total,
    items: row.items,
    bookingCode: row.booking_code,
  };
}

export function owned(query, owner) {
  if (owner.userId) return query.where('user_id', owner.userId);
  if (owner.guestToken)
    return query.whereNull('user_id').where('guest_hash', hash(owner.guestToken));
  throw new HttpError(404, 'Không tìm thấy phiên đặt vé');
}

export async function inspectHold(db, booking, holdId, owner) {
  const hold = await booking.inspectHold(db, { holdId, ...owner });
  if (!hold) throw new HttpError(404, 'Không tìm thấy lượt giữ ghế');
  return holdDetails.parse(hold);
}

export async function createCheckout(db, booking, input, owner, requestId) {
  return db.transaction(async (trx) => {
    const hold = await inspectHold(trx, booking, input.holdId, owner);
    if (Date.parse(hold.expiresAt) <= Date.now())
      throw new HttpError(409, 'Lượt giữ ghế đã hết hạn');
    const menu = await trx('concessions')
      .where('active', true)
      .whereIn(
        'id',
        input.items.map((item) => item.concessionId)
      )
      .select('id', 'name', 'price');
    const byId = new Map(menu.map((item) => [item.id, item]));
    const items = input.items.map(({ concessionId, quantity }) => {
      const item = byId.get(concessionId);
      if (!item) throw new HttpError(409, 'Một món đã ngừng bán. Vui lòng cập nhật giỏ hàng');
      return { name: item.name, price: item.price, quantity };
    });
    const total =
      hold.ticketTotal + items.reduce((sum, item) => sum + item.price * item.quantity, 0);
    if (total !== input.expectedTotal)
      throw new HttpError(409, 'Giá đã thay đổi. Vui lòng kiểm tra lại tổng tiền');
    const [row] = await trx('checkouts')
      .insert({
        id: randomUUID(),
        hold_id: input.holdId,
        user_id: owner.userId ?? null,
        guest_hash: owner.userId ? null : hash(owner.guestToken),
        contact: input.contact,
        hold,
        items: JSON.stringify(items),
        total,
        status: 'ready',
        request_id: requestId,
      })
      .returning('*');
    return row;
  });
}

export async function startCheckout(db, booking, id, owner, outcome) {
  return db.transaction(async (trx) => {
    const row = await owned(trx('checkouts').where('id', id), owner).forUpdate().first();
    if (!row) throw new HttpError(404, 'Không tìm thấy phiên đặt vé');
    if (row.status !== 'ready') {
      if (row.outcome && row.outcome !== outcome)
        throw new HttpError(409, 'Thanh toán đã được gửi');
      return row;
    }
    const update =
      Date.parse(row.hold.expiresAt) <= Date.now()
        ? { status: 'expired' }
        : {
            status: 'pending',
            attempt_id: randomUUID(),
            outcome,
            retry_at: new Date(),
          };
    if (update.attempt_id)
      await booking.reserveForPayment(trx, {
        holdId: row.hold_id,
        checkoutId: id,
        expiresAt: row.hold.expiresAt,
        ...owner,
      });
    const [updated] = await trx('checkouts').where('id', id).update(update).returning('*');
    return updated;
  });
}

export async function applyPaymentResult(db, booking, result) {
  return db.transaction(async (trx) => {
    const row = await trx('checkouts').where('id', result.checkoutId).forUpdate().first();
    if (!row || row.attempt_id !== result.attemptId || row.total !== result.amount) {
      throw new HttpError(409, 'Giao dịch không khớp phiên đặt vé');
    }
    if (result.eventId) {
      const [inserted] = await trx('payment_webhook_events')
        .insert({
          event_id: result.eventId,
          checkout_id: row.id,
        })
        .onConflict('event_id')
        .ignore()
        .returning('event_id');
      if (!inserted) {
        const previous = await trx('payment_webhook_events')
          .where('event_id', result.eventId)
          .first();
        if (previous.checkout_id !== row.id) throw new HttpError(409, 'Mã sự kiện bị trùng');
        return row;
      }
    }
    if (row.status === result.status) return row;
    if (row.status !== 'pending') throw new HttpError(409, 'Kết quả giao dịch mâu thuẫn');
    const update = { status: result.status };
    if (result.status === 'succeeded') {
      if (Date.parse(result.settledAt) >= Date.parse(row.hold.expiresAt)) {
        throw new HttpError(409, 'Giao dịch đã quá hạn');
      }
      const code = await booking.confirm(trx, {
        holdId: row.hold_id,
        checkoutId: row.id,
        attemptId: row.attempt_id,
        userId: row.user_id,
        contact: row.contact,
        hold: row.hold,
        items: row.items,
        total: row.total,
      });
      update.booking_code = bookingLookup.shape.code.parse(code);
      update.ticket_event_id = randomUUID();
      update.retry_at = new Date();
    } else {
      await booking.release(trx, {
        holdId: row.hold_id,
        checkoutId: row.id,
        status: result.status,
      });
    }
    const [updated] = await trx('checkouts').where('id', row.id).update(update).returning('*');
    return updated;
  });
}

export async function processCheckout(db, { booking, payment, notify }) {
  const row = await db.transaction(async (trx) => {
    const job = await trx('checkouts')
      .where('retry_at', '<=', trx.fn.now())
      .where((where) =>
        where.where('status', 'pending').orWhere((ticket) => {
          ticket.whereNotNull('ticket_event_id').whereNull('ticket_sent_at');
        })
      )
      .orderBy('retry_at')
      .forUpdate()
      .skipLocked()
      .first();
    if (job)
      await trx('checkouts')
        .where('id', job.id)
        .update({ retry_at: new Date(Date.now() + 15_000) });
    return job;
  });
  if (!row) return;
  if (row.status === 'pending') {
    const options = { requestId: row.request_id };
    let response = await payment('/internal/v1/payments/' + row.attempt_id, {
      ...options,
      scope: 'payments:read',
    });
    if (response.status === 404) {
      await response.body?.cancel();
      response = await payment('/internal/v1/payments', {
        ...options,
        scope: 'payments:write',
        body: {
          attemptId: row.attempt_id,
          checkoutId: row.id,
          amount: row.total,
          expiresAt: row.hold.expiresAt,
          outcome: row.outcome,
        },
      });
    }
    if (!response.ok) {
      await response.body?.cancel();
      throw new HttpError(503, 'Đối soát thanh toán sẽ được thử lại');
    }
    const result = paymentResult.parse((await response.json()).data);
    await applyPaymentResult(db, booking, result);
  } else {
    const response = await notify('/internal/v1/tickets', {
      scope: 'tickets:send',
      requestId: row.request_id,
      body: ticketEvent.parse({
        eventId: row.ticket_event_id,
        checkoutId: row.id,
        bookingCode: row.booking_code,
        contact: row.contact,
        hold: row.hold,
      }),
    });
    await response.body?.cancel();
    if (!response.ok) throw new HttpError(503, 'Yêu cầu gửi vé sẽ được thử lại');
    await db('checkouts').where('id', row.id).update({ ticket_sent_at: db.fn.now() });
  }
}
