import nodemailer from 'nodemailer';
import QRCode from 'qrcode';
import { formatDateTime } from '@cinema/shared';
import { env } from '../../src/config/env.js';
import { db } from '../../src/database.js';

if (process.env.ENABLE_CHECKOUT_TEST_FIXTURES !== 'true')
  throw new Error('Checkout test fixtures are disabled');

export async function prepare() {
  await db.raw('CREATE TABLE IF NOT EXISTS fixture_deliveries (event_id uuid PRIMARY KEY)');
}

const mail = nodemailer.createTransport({
  host: env.SMTP_HOST,
  port: env.SMTP_PORT,
  secure: false,
  disableFileAccess: true,
  disableUrlAccess: true,
});
export async function acceptTicket(event) {
  await db.transaction(async (trx) => {
    const [inserted] = await trx('fixture_deliveries')
      .insert({ event_id: event.eventId })
      .onConflict('event_id')
      .ignore()
      .returning('event_id');
    if (inserted)
      await mail.sendMail({
        from: 'cinema@example.test',
        to: event.contact.email,
        subject: 'Vé xem phim ' + event.bookingCode,
        text: [
          'Mã đặt chỗ của bạn: ' + event.bookingCode,
          event.hold.movieTitle + ' · ' + event.hold.cinemaName,
          formatDateTime(event.hold.startsAt),
          'Ghế ' + event.hold.seats.join(', '),
        ].join('\n'),
        attachments: [
          {
            filename: 'ticket-qr.png',
            content: await QRCode.toBuffer(event.bookingCode),
            contentType: 'image/png',
          },
        ],
      });
  });
}
