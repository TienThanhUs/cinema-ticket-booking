import nodemailer from 'nodemailer';

export function createMailTransport({
  smtpHost,
  smtpPort,
  smtpSecure = false,
  smtpUser,
  smtpPassword,
  resendApiKey,
  fetchImpl = globalThis.fetch,
} = {}) {
  if (!resendApiKey) {
    return nodemailer.createTransport({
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
  }
  return {
    async sendMail({ from, to, subject, text, html, attachments }) {
      const recipients = Array.isArray(to) ? to : [to];
      const body = {
        from,
        to: recipients,
        subject,
        ...(text && { text }),
        ...(html && { html }),
        ...(attachments?.length && {
          attachments: attachments.map(({ filename, content, contentType }) => {
            if (!Buffer.isBuffer(content)) throw new Error('Attachment must be a buffer');
            return {
              filename,
              content: content.toString('base64'),
              ...(contentType && { content_type: contentType }),
            };
          }),
        }),
      };
      const response = await fetchImpl('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: 'Bearer ' + resendApiKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(15000),
      });
      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        const message = typeof payload.message === 'string' ? payload.message.toLowerCase() : '';
        const reason = /api.?key|authorization|bearer/.test(message)
          ? 'API_KEY'
          : /testing|only send|own email/.test(message)
            ? 'TEST_RECIPIENT'
            : /domain|verify.*sender|sender.*verif/.test(message)
              ? 'DOMAIN'
              : /recipient|\bto\b/.test(message)
                ? 'RECIPIENT'
                : /\bfrom\b|sender/.test(message)
                  ? 'SENDER'
                  : 'REQUEST';
        const error = new Error('Email provider rejected the request');
        error.code = 'EMAIL_PROVIDER_' + response.status + '_' + reason;
        throw error;
      }
      return { accepted: recipients, rejected: [] };
    },
  };
}
