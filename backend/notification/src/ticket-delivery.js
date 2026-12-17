import nodemailer from 'nodemailer';
import QRCode from 'qrcode';
import { isDeepStrictEqual } from 'node:util';
import { formatDateTime } from '@cinema/shared';
import { HttpError } from '@cinema/shared/server/http';

const LEASE_MS = 120000;
const SMTP_ERROR_CODES = new Set(['EAUTH', 'ECONNECTION', 'ETIMEDOUT', 'EENVELOPE', 'EMESSAGE']);

function deliveryFailure(error) {
  if (error?.code === 'RECIPIENT_REJECTED')
    return { code: 'RECIPIENT_REJECTED', message: 'Máy chủ thư từ chối người nhận' };
  if (error?.code === 'RECIPIENT_NOT_ACCEPTED')
    return { code: 'RECIPIENT_NOT_ACCEPTED', message: 'Máy chủ thư chưa chấp nhận người nhận' };
  if (SMTP_ERROR_CODES.has(error?.code))
    return { code: error.code, message: 'Không thể gửi email qua máy chủ thư' };
  return { code: 'DELIVERY_ERROR', message: 'Không thể gửi vé điện tử' };
}

export function ticketEmail(event, qr, from = 've@cinema.local') {
  return {
    from,
    to: event.contact.email,
    subject: 'Vé xem phim ' + event.bookingCode,
    text: [
      'Xin chào ' + event.contact.name + ',',
      'Mã đặt chỗ: ' + event.bookingCode,
      event.hold.movieTitle + ' · ' + event.hold.cinemaName,
      'Suất chiếu: ' + formatDateTime(event.hold.startsAt),
      'Ghế: ' + event.hold.seats.join(', '),
      'Vui lòng xuất trình mã QR đính kèm khi đến rạp.',
    ].join('\n'),
    attachments: [{ filename: 'ticket-qr.png', content: qr, contentType: 'image/png' }],
  };
}

export function createTicketDelivery(
  db,
  {
    smtpHost,
    smtpPort,
    smtpFrom,
    smtpSecure = false,
    smtpUser,
    smtpPassword,
    maxAttempts = 5,
    transport,
  } = {}
) {
  const mail =
    transport ??
    nodemailer.createTransport({
      host: smtpHost,
      port: smtpPort,
      secure: smtpSecure,
      ...(smtpUser && smtpPassword && { auth: { user: smtpUser, pass: smtpPassword } }),
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 10000,
      disableFileAccess: true,
      disableUrlAccess: true,
    });

  async function acceptTicket(event) {
    const inserted = await db('ticket_deliveries')
      .insert({ event_id: event.eventId, checkout_id: event.checkoutId, payload: event })
      .onConflict()
      .ignore()
      .returning('event_id');
    if (inserted.length) return;
    const existing = await db('ticket_deliveries')
      .where('event_id', event.eventId)
      .orWhere('checkout_id', event.checkoutId)
      .first();
    if (
      !existing ||
      existing.event_id !== event.eventId ||
      existing.checkout_id !== event.checkoutId ||
      !isDeepStrictEqual(existing.payload, event)
    ) {
      throw new HttpError(409, 'Sự kiện gửi vé xung đột với dữ liệu đã lưu');
    }
  }

  async function deliverNext() {
    const row = await db.transaction(async (trx) => {
      const candidate = await trx('ticket_deliveries')
        .whereIn('status', ['pending', 'sending'])
        .where('retry_at', '<=', trx.fn.now())
        .orderBy('retry_at', 'asc')
        .forUpdate()
        .skipLocked()
        .first();
      if (!candidate) return null;
      if (candidate.attempts >= maxAttempts) {
        await trx('ticket_deliveries')
          .where({
            event_id: candidate.event_id,
            status: candidate.status,
            attempts: candidate.attempts,
          })
          .update({
            status: 'failed',
            last_error_code: 'LEASE_EXPIRED',
            last_error_message: 'Phiên gửi thư bị gián đoạn',
          });
        return null;
      }
      await trx('ticket_deliveries')
        .where({
          event_id: candidate.event_id,
          status: candidate.status,
          attempts: candidate.attempts,
        })
        .update({
          status: 'sending',
          attempts: candidate.attempts + 1,
          retry_at: new Date(Date.now() + LEASE_MS),
        });
      return {
        eventId: candidate.event_id,
        payload: candidate.payload,
        attempts: candidate.attempts + 1,
      };
    });
    if (!row) return false;

    try {
      const qr = await QRCode.toBuffer(row.payload.bookingCode, { type: 'png' });
      const result = await mail.sendMail(ticketEmail(row.payload, qr, smtpFrom));
      const recipient = row.payload.contact.email.toLowerCase();
      if (result?.rejected?.some((address) => address.toLowerCase() === recipient)) {
        throw { code: 'RECIPIENT_REJECTED' };
      }
      if (!result?.accepted?.some((address) => address.toLowerCase() === recipient)) {
        throw { code: 'RECIPIENT_NOT_ACCEPTED' };
      }
    } catch (error) {
      const delay = Math.min(3600000, 1000 * 2 ** Math.min(row.attempts - 1, 11));
      const failure = deliveryFailure(error);
      await db('ticket_deliveries')
        .where({ event_id: row.eventId, status: 'sending', attempts: row.attempts })
        .update({
          status: row.attempts >= maxAttempts ? 'failed' : 'pending',
          retry_at: new Date(Date.now() + delay),
          last_error_code: failure.code,
          last_error_message: failure.message,
        });
      return true;
    }
    await db('ticket_deliveries')
      .where({ event_id: row.eventId, status: 'sending', attempts: row.attempts })
      .update({
        status: 'delivered',
        delivered_at: new Date(),
        last_error_code: null,
        last_error_message: null,
      });
    return true;
  }

  return { acceptTicket, deliverNext };
}
