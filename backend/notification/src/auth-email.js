import nodemailer from 'nodemailer';

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function createAuthEmailSender({
  smtpHost,
  smtpPort,
  smtpFrom = 've@cinema.local',
  smtpSecure = false,
  smtpUser,
  smtpPassword,
  transport,
} = {}) {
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

  async function sendAuthMail({ to, subject, text, html }) {
    await mail.sendMail({ from: smtpFrom, to, subject, text, html });
  }

  return {
    async sendVerificationEmail({ email, fullName, verifyUrl }) {
      const safeName = escapeHtml(fullName);
      const safeUrl = escapeHtml(verifyUrl);
      await sendAuthMail({
        to: email,
        subject: 'Xác thực tài khoản Cinema VN',
        text: [
          `Xin chào ${fullName},`,
          'Vui lòng mở liên kết dưới đây để xác thực email và kích hoạt tài khoản của bạn:',
          verifyUrl,
          'Liên kết có hiệu lực trong 24 giờ.',
        ].join('\n\n'),
        html: `<p>Xin chào <strong>${safeName}</strong>,</p><p>Vui lòng nhấn vào liên kết sau để xác thực email và kích hoạt tài khoản của bạn:</p><p><a href="${safeUrl}">Xác thực tài khoản</a></p><p>Liên kết có hiệu lực trong 24 giờ.</p>`,
      });
    },

    async sendPasswordResetEmail({ email, fullName, resetUrl }) {
      const safeName = escapeHtml(fullName);
      const safeUrl = escapeHtml(resetUrl);
      await sendAuthMail({
        to: email,
        subject: 'Đặt lại mật khẩu Cinema VN',
        text: [
          `Xin chào ${fullName},`,
          'Chúng tôi nhận được yêu cầu đặt lại mật khẩu cho tài khoản của bạn. Mở liên kết sau để tiếp tục:',
          resetUrl,
          'Liên kết có hiệu lực trong 30 phút. Nếu bạn không yêu cầu, hãy bỏ qua email này.',
        ].join('\n\n'),
        html: `<p>Xin chào <strong>${safeName}</strong>,</p><p>Chúng tôi nhận được yêu cầu đặt lại mật khẩu cho tài khoản của bạn:</p><p><a href="${safeUrl}">Đặt lại mật khẩu</a></p><p>Liên kết có hiệu lực trong 30 phút. Nếu bạn không yêu cầu, hãy bỏ qua email này.</p>`,
      });
    },
  };
}
