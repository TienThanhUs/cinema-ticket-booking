import { randomBytes, randomUUID } from 'node:crypto';
import knex from 'knex';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { webhookSignature } from '@cinema/shared/server/service-auth';
import { createApp } from '../src/app.js';
import { processCheckout } from '../src/modules/checkout-service.js';
import { booking, prepare, seedHold } from './fixtures/booking.js';

const databaseUrl = process.env.API_TEST_DATABASE_URL;
const origin = 'http://localhost:5173';
const secret = 'checkout-test-webhook-secret-used-by-supertest';
const guestToken = randomBytes(32).toString('base64url');
const cookie = 'cinema_guest=' + guestToken;
const contact = { name: 'Khách kiểm thử', email: 'test@example.test' };
const concessions = '/api/v1/admin/concessions';
const base = '/api/v1/checkouts';

describe.skipIf(!databaseUrl)('checkout integration (PostgreSQL)', () => {
  const db = databaseUrl && knex({ client: 'pg', connection: databaseUrl });
  let app;
  beforeAll(async () => {
    if (!new URL(databaseUrl).pathname.endsWith('_test'))
      throw new Error('API tests require a test database');
    await db.migrate.latest({ directory: './migrations' });
    await prepare(db);
    app = createApp({
      db,
      booking,
      webhookSecret: secret,
      secureCookies: false,
      demo: true,
      identity(req) {
        const user = req.get('x-test-role');
        return user && { id: user, role: user, contact };
      },
    });
  });
  afterAll(async () => {
    await db?.destroy();
  });

  const create = (id, extra) =>
    request(app)
      .post(base)
      .set({ origin, cookie })
      .send({
        holdId: id,
        contact,
        items: [],
        expectedTotal: 180000,
        ...extra,
      });
  const pay = (id, outcome = 'succeeded') =>
    request(app)
      .post(base + '/' + id + '/payment')
      .set({ origin, cookie })
      .send({ outcome });
  const signWebhook = (payload, { secretKey = secret, age = 0 } = {}) => {
    const body = JSON.stringify(payload);
    const timestamp = String(Math.floor(Date.now() / 1000) - age);
    return request(app)
      .post('/internal/v1/webhooks/payment')
      .set({
        'content-type': 'application/json',
        'x-webhook-timestamp': timestamp,
        'x-webhook-signature': webhookSignature(secretKey, timestamp, body),
      })
      .send(body);
  };

  async function pending() {
    const { id } = await seedHold(db, { guestToken });
    const { body } = await create(id).expect(201);
    await pay(body.data.id).expect(202);
    return db('checkouts').where('id', body.data.id).first();
  }

  function event(row, status = 'succeeded') {
    return {
      eventId: randomUUID(),
      checkoutId: row.id,
      attemptId: row.attempt_id,
      amount: row.total,
      status,
      settledAt: new Date().toISOString(),
    };
  }

  it('creates, lists, updates, reads and disables a concession with server-side admin checks', async () => {
    const item = { name: 'Combo ' + randomUUID(), price: 45000 };
    const admin = { 'x-test-role': 'admin' };
    await request(app).post(concessions).send(item).expect(401);
    await request(app).get(concessions).set('x-test-role', 'customer').expect(403);
    await request(app)
      .post(concessions)
      .set(admin)
      .send({ ...item, price: 2.5 })
      .expect(422);
    const { body } = await request(app).post(concessions).set(admin).send(item).expect(201);
    const url = concessions + '/' + body.data.id;
    await request(app).get(url).set(admin).expect(200);
    await request(app)
      .get(concessions + '/' + randomUUID())
      .set(admin)
      .expect(404);
    await request(app).get(concessions).set(admin).expect(200);
    await request(app)
      .put(url)
      .set(admin)
      .send({ ...item, price: 50000 })
      .expect(200);
    await request(app)
      .put(concessions + '/' + randomUUID())
      .set(admin)
      .send(item)
      .expect(404);
    await request(app).delete(url).set(admin).expect(204);
    await request(app)
      .delete(concessions + '/' + randomUUID())
      .set(admin)
      .expect(404);
    const menu = await request(app).get('/api/v1/concessions').expect(200);
    expect(menu.body.data.some((entry) => entry.id === body.data.id)).toBe(false);
    await request(app).get('/api/v1/concessions?pageSize=101').expect(422);
  });

  it('validates owner, normalizes no-store responses, and rejects a changed total or cross-origin submit', async () => {
    const { id } = await seedHold(db, { guestToken });
    await request(app)
      .get('/api/v1/checkout-holds/' + id)
      .expect(404);
    await request(app)
      .get('/api/v1/checkout-holds/' + id)
      .set({ cookie })
      .expect(200)
      .expect('Cache-Control', 'no-store');
    await request(app)
      .post(base)
      .set({ origin: 'https://other.invalid', cookie })
      .send({})
      .expect(403);
    await create(id, { expectedTotal: 1 }).expect(409);
    await create(randomUUID()).expect(404);
    const { body } = await create(id).expect(201);
    await request(app)
      .get(base + '/' + body.data.id)
      .set('x-test-role', 'other')
      .expect(404);
    await request(app)
      .get(base + '/' + body.data.id)
      .set({ cookie })
      .expect(200);
  });

  it('captures the current price and rejects inactive items', async () => {
    const id = randomUUID();
    await db('concessions').insert({
      id,
      name: 'Bắp',
      price: 10000,
      active: true,
      description: '',
    });
    const held = await seedHold(db, { guestToken });
    const items = [{ concessionId: id, quantity: 2 }];
    const { body } = await create(held.id, { items, expectedTotal: 200000 }).expect(201);
    await db('concessions').where({ id }).update({ active: false });
    expect(body.data.items).toEqual([{ name: 'Bắp', price: 10000, quantity: 2 }]);
    await create(held.id, { items, expectedTotal: 200000 }).expect(409);
  });

  it('prevents concurrent checkout reservations and conflicting outcomes', async () => {
    const hold = await seedHold(db, { guestToken });
    const drafts = await Promise.all([create(hold.id), create(hold.id)]);
    const ids = drafts.map(({ body }) => body.data.id);
    const responses = await Promise.all(ids.map((id) => pay(id)));
    expect(responses.map(({ status }) => status).sort()).toEqual([202, 409]);
    const ready = responses.find(({ status }) => status === 202).body.data.id;
    await pay(ready).expect(202);
    await pay(ready, 'failed').expect(409);
  });

  it('rejects an expired hold and denies access with a different guest cookie', async () => {
    const { id } = await seedHold(
      db,
      { guestToken },
      { details: { expiresAt: new Date(0).toISOString() } }
    );
    await create(id).expect(409);
    await request(app)
      .get('/api/v1/checkout-holds/' + id)
      .set('cookie', 'cinema_guest=' + randomBytes(32).toString('base64url'))
      .expect(404);
  });

  it('authenticates webhook payloads, applies a successful event once and masks lookup contact', async () => {
    const row = await pending();
    const message = event(row);
    await signWebhook(message, { secretKey: 'wrong' }).expect(401);
    await signWebhook(message, { age: 301 }).expect(401);
    await signWebhook({ ...message, amount: 1 }).expect(409);
    await signWebhook(message).expect(204);
    await signWebhook(message).expect(204);
    const result = await request(app)
      .get(base + '/' + row.id)
      .set({ cookie })
      .expect(200);
    const found = await request(app)
      .post('/api/v1/bookings/lookup')
      .send({ code: result.body.data.bookingCode })
      .expect(200)
      .expect('Cache-Control', 'no-store');
    expect(found.body.data.status).toBe('confirmed');
    expect(found.body.data.maskedEmail).toBe('t***@example.test');
    expect(JSON.stringify(found.body)).not.toContain(contact.email);
    await request(app)
      .post('/api/v1/bookings/lookup')
      .send({ code: randomBytes(16).toString('base64url') })
      .expect(404);
    expect(await db('payment_webhook_events').where({ event_id: message.eventId })).toHaveLength(1);
  });

  it('releases a reserved hold after failure', async () => {
    const row = await pending();
    await signWebhook(event(row, 'failed')).expect(204);
    expect((await db('fixture_holds').where('id', row.hold_id).first()).status).toBe('released');
  });

  it('reconciles payment and dispatches a stable ticket event with retries', async () => {
    const row = await pending();
    await db('checkouts')
      .whereNot('id', row.id)
      .update({ retry_at: new Date(Date.now() + 60_000) });
    const result = event(row);
    delete result.eventId;
    const payment = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 404 }))
      .mockResolvedValueOnce(Response.json({ data: result }));
    const notify = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockResolvedValueOnce(new Response(null, { status: 202 }));
    await processCheckout(db, { booking, payment, notify });
    await expect(processCheckout(db, { booking, payment, notify })).rejects.toThrow();
    await db('checkouts').where('id', row.id).update({ retry_at: new Date() });
    await processCheckout(db, { booking, payment, notify });
    expect(notify.mock.calls[0][1].body.eventId).toBe(notify.mock.calls[1][1].body.eventId);
    expect((await db('checkouts').where('id', row.id).first()).ticket_sent_at).not.toBeNull();
  });
});
