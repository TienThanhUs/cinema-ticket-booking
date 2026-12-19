import { generateKeyPairSync, randomBytes } from 'node:crypto';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import {
  loadPrivateKey,
  loadPublicKey,
  signServiceToken,
} from '@cinema/shared/server/service-auth';
import { createApp } from '../src/app.js';

async function createServiceCreds() {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519', {
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });
  return {
    key: randomBytes(24).toString('hex'),
    privateKey: await loadPrivateKey(privateKey),
    publicKey: await loadPublicKey(publicKey),
  };
}

describe('auth email notification routes', () => {
  it('rejects unauthenticated requests and invalid scopes with 401', async () => {
    const creds = await createServiceCreds();
    const sendMail = vi.fn().mockResolvedValue({ accepted: ['user@cinema.vn'] });
    const app = createApp({
      key: creds.key,
      publicKey: creds.publicKey,
      transport: { sendMail },
    });

    await request(app)
      .post('/internal/v1/notifications/verify-email')
      .send({
        email: 'user@cinema.vn',
        fullName: 'Nguyễn Văn A',
        verifyUrl: 'https://cinema.vn/verify-email?token=abc',
      })
      .expect(401);

    const wrongScopeToken = await signServiceToken(creds.privateKey, {
      issuer: 'api',
      audience: 'notification',
      scope: 'tickets:send',
    });

    await request(app)
      .post('/internal/v1/notifications/verify-email')
      .set('x-api-key', creds.key)
      .set('authorization', `Bearer ${wrongScopeToken}`)
      .send({
        email: 'user@cinema.vn',
        fullName: 'Nguyễn Văn A',
        verifyUrl: 'https://cinema.vn/verify-email?token=abc',
      })
      .expect(401);

    expect(sendMail).not.toHaveBeenCalled();
  });

  it('rejects invalid payloads with 400/422', async () => {
    const creds = await createServiceCreds();
    const sendMail = vi.fn();
    const app = createApp({
      key: creds.key,
      publicKey: creds.publicKey,
      transport: { sendMail },
    });

    const token = await signServiceToken(creds.privateKey, {
      issuer: 'api',
      audience: 'notification',
      scope: 'auth:email',
    });

    const res = await request(app)
      .post('/internal/v1/notifications/verify-email')
      .set('x-api-key', creds.key)
      .set('authorization', `Bearer ${token}`)
      .send({
        email: 'not-an-email',
        fullName: 'A',
        verifyUrl: 'not-a-url',
      });

    expect([400, 422]).toContain(res.status);
    expect(sendMail).not.toHaveBeenCalled();
  });

  it('sends escaped verification email and reset password email with 202', async () => {
    const creds = await createServiceCreds();
    const sendMail = vi.fn().mockResolvedValue({ accepted: ['user@cinema.vn'] });
    const app = createApp({
      key: creds.key,
      publicKey: creds.publicKey,
      transport: { sendMail },
    });

    const token = await signServiceToken(creds.privateKey, {
      issuer: 'api',
      audience: 'notification',
      scope: 'auth:email',
    });

    await request(app)
      .post('/internal/v1/notifications/verify-email')
      .set('x-api-key', creds.key)
      .set('authorization', `Bearer ${token}`)
      .send({
        email: 'user@cinema.vn',
        fullName: '<script>alert(1)</script>',
        verifyUrl: 'https://cinema.vn/verify-email?token=tok123',
      })
      .expect(202);

    expect(sendMail).toHaveBeenCalledTimes(1);
    const verifyMail = sendMail.mock.calls[0][0];
    expect(verifyMail.to).toBe('user@cinema.vn');
    expect(verifyMail.html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(verifyMail.html).not.toContain('<script>');
    expect(verifyMail.text).toContain('https://cinema.vn/verify-email?token=tok123');

    await request(app)
      .post('/internal/v1/notifications/reset-password')
      .set('x-api-key', creds.key)
      .set('authorization', `Bearer ${token}`)
      .send({
        email: 'user@cinema.vn',
        fullName: 'Nguyễn Văn A',
        resetUrl: 'https://cinema.vn/reset-password?token=rst456',
      })
      .expect(202);

    expect(sendMail).toHaveBeenCalledTimes(2);
    const resetMail = sendMail.mock.calls[1][0];
    expect(resetMail.to).toBe('user@cinema.vn');
    expect(resetMail.text).toContain('https://cinema.vn/reset-password?token=rst456');
  });
});
