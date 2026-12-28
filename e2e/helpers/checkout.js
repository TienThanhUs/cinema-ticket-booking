import { expect } from '@playwright/test';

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

export async function expectTicketRecipient(request, mailpit, bookingCode, email, timeout) {
  await expect
    .poll(
      async () => {
        const inbox = await request.get(`${mailpit}/api/v1/search`, {
          params: { query: `to:${email}` },
          maxRedirects: 0,
          timeout: 4000,
        });
        expect(inbox.status()).toBe(200);
        const { messages } = await inbox.json();
        return messages
          .filter(({ Subject }) => Subject === `Vé xem phim ${bookingCode}`)
          .map(({ To }) => To.map(({ Address }) => Address));
      },
      { timeout }
    )
    .toEqual([[email]]);
}
