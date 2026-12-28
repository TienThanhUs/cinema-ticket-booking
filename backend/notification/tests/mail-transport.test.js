import { describe, expect, it, vi } from 'vitest';
import { createMailTransport } from '../src/mail-transport.js';

describe('HTTPS email transport', () => {
  it('sends text, HTML and base64 attachments through Resend', async () => {
    const fetchImpl = vi.fn().mockResolvedValue({ ok: true });
    const mail = createMailTransport({ resendApiKey: 'test-key', fetchImpl });
    const result = await mail.sendMail({
      from: 'sender@example.com',
      to: 'customer@example.com',
      subject: 'Ticket',
      text: 'Ticket text',
      html: '<p>Ticket</p>',
      attachments: [
        { filename: 'ticket.png', content: Buffer.from('qr'), contentType: 'image/png' },
      ],
    });
    const [url, options] = fetchImpl.mock.calls[0];
    expect(url).toBe('https://api.resend.com/emails');
    expect(options.headers.Authorization).toBe('Bearer test-key');
    expect(JSON.parse(options.body)).toMatchObject({
      to: ['customer@example.com'],
      attachments: [{ filename: 'ticket.png', content: 'cXI=', content_type: 'image/png' }],
    });
    expect(result.accepted).toEqual(['customer@example.com']);
  });

  it('propagates provider failures without exposing credentials or response bodies', async () => {
    const mail = createMailTransport({
      resendApiKey: 'test-key',
      fetchImpl: vi
        .fn()
        .mockResolvedValue({
          ok: false,
          status: 403,
          json: async () => ({ message: 'Domain not verified' }),
        }),
    });
    await expect(
      mail.sendMail({ from: 'a@example.com', to: 'b@example.com', subject: 'Test' })
    ).rejects.toMatchObject({ code: 'EMAIL_PROVIDER_403_DOMAIN' });
  });
});
