import { generateKeyPairSync, randomUUID } from 'node:crypto';
import knex from 'knex';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  loadPrivateKey,
  loadPublicKey,
  signServiceToken,
} from '@cinema/shared/server/service-auth';
import { createApp } from '../src/app.js';

const databaseUrl = process.env.PAYMENT_TEST_DATABASE_URL;
const secret = 'payment-test-api-key-used-by-supertest';
const base = '/internal/v1/payments';
const input = (overrides) => ({
  attemptId: randomUUID(),
  checkoutId: randomUUID(),
  amount: 123000,
  expiresAt: new Date(Date.now() + 60_000).toISOString(),
  outcome: 'succeeded',
  ...overrides,
});

describe.skipIf(!databaseUrl)('payment integration (PostgreSQL)', () => {
  const db = databaseUrl && knex({ client: 'pg', connection: databaseUrl });
  let app;
  let privateKey;

  beforeAll(async () => {
    if (!new URL(databaseUrl).pathname.endsWith('_test'))
      throw new Error('Payment tests require a test database');
    await db.migrate.latest({ directory: './migrations' });
    const pair = generateKeyPairSync('ed25519', {
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
      publicKeyEncoding: { type: 'spki', format: 'pem' },
    });
    privateKey = await loadPrivateKey(pair.privateKey);
    app = createApp({
      db,
      key: secret,
      publicKey: await loadPublicKey(pair.publicKey),
      demo: true,
    });
  });
  afterAll(async () => {
    await db?.destroy();
  });

  async function headers(scope, audience = 'payment', key = secret) {
    return {
      'x-api-key': key,
      authorization:
        'Bearer ' + (await signServiceToken(privateKey, { issuer: 'api', audience, scope })),
    };
  }

  it('persists and returns a stable result and one outbox event on simultaneous retries', async () => {
    const payment = input();
    const auth = await headers('payments:write');
    const responses = await Promise.all(
      [1, 2].map(() => request(app).post(base).set(auth).send(payment))
    );
    for (const response of responses) expect(response.status).toBe(200);
    expect(responses[0].body).toEqual(responses[1].body);
    const rows = await db('payment_outbox').where('attempt_id', payment.attemptId);
    expect(rows).toHaveLength(1);
    const found = await request(app)
      .get(base + '/' + payment.attemptId)
      .set(await headers('payments:read'));
    expect(found.body).toEqual(responses[0].body);
  });

  it('settles failures and expirations', async () => {
    const auth = await headers('payments:write');
    const failed = await request(app)
      .post(base)
      .set(auth)
      .send(input({ outcome: 'failed' }));
    const expired = await request(app)
      .post(base)
      .set(auth)
      .send(input({ expiresAt: new Date(Date.now() - 500).toISOString() }));
    expect(failed.body.data.status).toBe('failed');
    expect(expired.body.data.status).toBe('expired');
  });
  it('rejects changed terms on a retry', async () => {
    const payment = input();
    const auth = await headers('payments:write');
    await request(app).post(base).set(auth).send(payment).expect(200);
    await request(app)
      .post(base)
      .set(auth)
      .send({ ...payment, amount: 1 })
      .expect(409);
  });
  it('rejects wrong audience, scope and API key', async () => {
    for (const auth of await Promise.all([
      headers('payments:read'),
      headers('payments:write', 'notification'),
      headers('payments:write', 'payment', 'wrong'),
    ]))
      await request(app).post(base).set(auth).send(input()).expect(401);
  });
  it('rejects invalid body and returns 404 for a missing attempt', async () => {
    await request(app)
      .post(base)
      .set(await headers('payments:write'))
      .send(input({ amount: -1 }))
      .expect(422);
    await request(app)
      .get(base + '/' + randomUUID())
      .set(await headers('payments:read'))
      .expect(404);
  });
});
