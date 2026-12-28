import { createHash } from 'node:crypto';
import { expect } from '@playwright/test';
import QRCode from 'qrcode';
import { formatDateTime } from '../../shared/src/utils/format.js';

export function localOrigin(value) {
  const url = new URL(value);
  if (
    !['http:', 'https:'].includes(url.protocol) ||
    !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) ||
    url.href !== `${url.origin}/`
  ) {
    throw new Error('Run checkout only with local app and Mailpit HTTP origins.');
  }
  return url.origin;
}

export async function captureResponse(page, method, path, action) {
  const [response] = await Promise.all([
    page.waitForResponse(
      (result) => result.request().method() === method && new URL(result.url()).pathname === path,
      { timeout: 10_000 }
    ),
    action(),
  ]);
  return response;
}

export async function expectTicketEmail(request, mailpit, { bookingCode, contact, hold }, timeout) {
  const subject = `Vé xem phim ${bookingCode}`;
  const options = { maxRedirects: 0, timeout: 4000 };
  let matches;
  await expect
    .poll(
      async () => {
        const inbox = await request.get(`${mailpit}/api/v1/search`, {
          ...options,
          params: { query: `to:${contact.email}` },
        });
        expect(inbox.status()).toBe(200);
        const { messages } = await inbox.json();
        matches = messages.filter(({ Subject }) => Subject === subject);
        return matches.length;
      },
      { timeout }
    )
    .toBe(1);

  const messagePath = `${mailpit}/api/v1/message/${encodeURIComponent(matches[0].ID)}`;
  const detail = await request.get(messagePath, options);
  expect(detail.status()).toBe(200);
  const message = await detail.json();
  expect(message.Subject).toBe(subject);
  expect(message.To.map(({ Address }) => Address)).toEqual([contact.email]);
  expect(message.Text.trimEnd().split(/\r?\n/)).toEqual([
    `Xin chào ${contact.name},`,
    `Mã đặt chỗ: ${bookingCode}`,
    `${hold.movieTitle} · ${hold.cinemaName}`,
    `Suất chiếu: ${formatDateTime(hold.startsAt)}`,
    `Ghế: ${hold.seats.join(', ')}`,
    'Vui lòng xuất trình mã QR đính kèm khi đến rạp.',
  ]);
  expect(message.Attachments).toHaveLength(1);
  const [attachment] = message.Attachments;
  expect(attachment).toMatchObject({ FileName: 'ticket-qr.png', ContentType: 'image/png' });
  expect(attachment.PartID).toMatch(/\S/);

  const image = await request.get(
    `${messagePath}/part/${encodeURIComponent(attachment.PartID)}`,
    options
  );
  expect(image.status()).toBe(200);
  expect(image.headers()['content-type']).toBe('image/png');
  // The notification service encodes the bare booking code using qrcode's PNG defaults.
  const expectedPng = await QRCode.toBuffer(bookingCode, { type: 'png' });
  const expectedHash = createHash('sha256').update(expectedPng).digest('hex');
  const downloadedHash = createHash('sha256')
    .update(await image.body())
    .digest('hex');
  expect(downloadedHash).toBe(expectedHash);
}
