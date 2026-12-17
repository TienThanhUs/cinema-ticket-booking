import { generateKeyPairSync, randomBytes, randomUUID } from 'node:crypto';
import knex from 'knex';
import QRCode from 'qrcode';
import request from 'supertest';
import { beforeAll, beforeEach, afterAll, describe, expect, it, vi } from 'vitest';
import {
  loadPrivateKey,
  loadPublicKey,
  signServiceToken,
} from '@cinema/shared/server/service-auth';
import { createApp } from '../src/app.js';
import { createTicketDelivery } from '../src/ticket-delivery.js';
import * as deliveryFailuresMigration from '../migrations/202612140002_delivery_failures.js';

const databaseUrl = process.env.NOTIFICATION_TEST_DATABASE_URL;
const describeDb = databaseUrl ? describe : describe.skip;
const event = () => ({
  eventId: randomUUID(),
  checkoutId: randomUUID(),
  bookingCode: randomBytes(16).toString('base64url'),
  contact: { name: 'Khách kiểm thử', email: 'guest@example.test' },
  hold: {
    movieTitle: 'Phim kiểm thử',
    cinemaName: 'Rạp kiểm thử',
    startsAt: '2026-12-14T10:00:00.000Z',
    expiresAt: '2026-12-14T09:00:00.000Z',
    seats: ['A1'],
    ticketTotal: 100000,
  },
});

describeDb('ticket delivery with notification test database', () => {
  let db;
  beforeAll(async () => {
    if (!new URL(databaseUrl).pathname.endsWith('_test'))
      throw new Error('A test database is required');
    db = knex({ client: 'pg', connection: databaseUrl });
    await db.migrate.latest({ directory: './migrations' });
  });
  beforeEach(async () => {
    await db('ticket_deliveries').del();
  });
  afterAll(async () => {
    await db?.destroy();
  });

  it('accepts once, sends a QR for the booking code, and records delivery', async () => {
    const sendMail = vi.fn().mockResolvedValue({ accepted: ['guest@example.test'] });
    const delivery = createTicketDelivery(db, { transport: { sendMail } });
    const ticket = event();
    await delivery.acceptTicket(ticket);
    await delivery.acceptTicket(ticket);
    await expect(delivery.acceptTicket({ ...ticket, eventId: randomUUID() })).rejects.toMatchObject(
      { status: 409 }
    );
    expect(await db('ticket_deliveries').where('checkout_id', ticket.checkoutId)).toHaveLength(1);
    expect(await db('ticket_deliveries').where('event_id', ticket.eventId)).toHaveLength(1);
    await delivery.deliverNext();
    expect(sendMail).toHaveBeenCalledOnce();
    const mail = sendMail.mock.calls[0][0];
    expect(mail.text).toContain(ticket.bookingCode);
    expect(mail.attachments[0].content).toEqual(
      await QRCode.toBuffer(ticket.bookingCode, { type: 'png' })
    );
    expect((await db('ticket_deliveries').where('event_id', ticket.eventId).first()).status).toBe(
      'delivered'
    );
    expect(await delivery.deliverNext()).toBe(false);
  });

  it('uses the database clock when selecting a newly accepted delivery', async () => {
    const ticket = event();
    const delivery = createTicketDelivery(db, {
      transport: { sendMail: vi.fn().mockResolvedValue({ accepted: [ticket.contact.email] }) },
    });
    await delivery.acceptTicket(ticket);

    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(0));
    try {
      expect(await delivery.deliverNext()).toBe(true);
    } finally {
      vi.useRealTimers();
    }

    expect((await db('ticket_deliveries').where('event_id', ticket.eventId).first()).status).toBe(
      'delivered'
    );
  });

  it('retains failed sends for retry without acknowledging delivery', async () => {
    const sendMail = vi
      .fn()
      .mockRejectedValueOnce(new Error('SMTP unavailable for guest@example.test'))
      .mockResolvedValue({ accepted: ['guest@example.test'], rejected: [] });
    const delivery = createTicketDelivery(db, { transport: { sendMail } });
    const ticket = event();
    await delivery.acceptTicket(ticket);
    const firstAttemptAt = Date.now();
    await delivery.deliverNext();
    let row = await db('ticket_deliveries').where('event_id', ticket.eventId).first();
    expect(row.status).toBe('pending');
    expect(row.attempts).toBe(1);
    expect(row.last_error_code).toBe('DELIVERY_ERROR');
    expect(row.last_error_message).not.toContain('guest@example.test');
    expect(row.retry_at.getTime()).toBeGreaterThanOrEqual(firstAttemptAt + 1000);
    expect(row.retry_at.getTime()).toBeLessThanOrEqual(Date.now() + 1100);
    await db('ticket_deliveries')
      .where('event_id', ticket.eventId)
      .update({ retry_at: new Date(0) });
    await delivery.deliverNext();
    row = await db('ticket_deliveries').where('event_id', ticket.eventId).first();
    expect(row.status).toBe('delivered');
    expect(row.last_error_code).toBeNull();
    expect(sendMail).toHaveBeenCalledTimes(2);
  });

  it.each([
    [{ accepted: [], rejected: ['guest@example.test'] }, 'RECIPIENT_REJECTED'],
    [{ accepted: [], rejected: [] }, 'RECIPIENT_NOT_ACCEPTED'],
    [{ accepted: ['other@example.test'], rejected: [] }, 'RECIPIENT_NOT_ACCEPTED'],
  ])('does not mark an unaccepted recipient delivered', async (result, code) => {
    const ticket = event();
    const delivery = createTicketDelivery(db, {
      transport: { sendMail: vi.fn().mockResolvedValue(result) },
    });
    await delivery.acceptTicket(ticket);
    await delivery.deliverNext();
    const row = await db('ticket_deliveries').where('event_id', ticket.eventId).first();
    expect(row.status).toBe('pending');
    expect(row.last_error_code).toBe(code);
    expect(row.delivered_at).toBeNull();
  });

  it('stops after the configured maximum attempts', async () => {
    const ticket = event();
    const sendMail = vi
      .fn()
      .mockRejectedValue(Object.assign(new Error('guest@example.test'), { code: 'ECONNECTION' }));
    const delivery = createTicketDelivery(db, { maxAttempts: 3, transport: { sendMail } });
    await delivery.acceptTicket(ticket);
    await delivery.deliverNext();
    await db('ticket_deliveries')
      .where('event_id', ticket.eventId)
      .update({ retry_at: new Date(0) });
    const secondAttemptAt = Date.now();
    await delivery.deliverNext();
    let row = await db('ticket_deliveries').where('event_id', ticket.eventId).first();
    expect(row.status).toBe('pending');
    expect(row.attempts).toBe(2);
    expect(row.retry_at.getTime()).toBeGreaterThanOrEqual(secondAttemptAt + 2000);
    expect(row.retry_at.getTime()).toBeLessThanOrEqual(Date.now() + 2100);
    await db('ticket_deliveries')
      .where('event_id', ticket.eventId)
      .update({ retry_at: new Date(0) });
    await delivery.deliverNext();
    row = await db('ticket_deliveries').where('event_id', ticket.eventId).first();
    expect(row.status).toBe('failed');
    expect(row.attempts).toBe(3);
    expect(row.last_error_code).toBe('ECONNECTION');
    expect(row.last_error_message).not.toContain(ticket.contact.email);
    expect(await delivery.deliverNext()).toBe(false);
    expect(sendMail).toHaveBeenCalledTimes(3);
  });

  it('recovers an abandoned sending record after its lease expires', async () => {
    const ticket = event();
    const sendMail = vi.fn().mockResolvedValue({ accepted: [ticket.contact.email] });
    const delivery = createTicketDelivery(db, { transport: { sendMail } });
    await delivery.acceptTicket(ticket);
    await db('ticket_deliveries')
      .where('event_id', ticket.eventId)
      .update({ status: 'sending', attempts: 1, retry_at: new Date(0) });
    await delivery.deliverNext();
    expect((await db('ticket_deliveries').where('event_id', ticket.eventId).first()).status).toBe(
      'delivered'
    );
    expect(sendMail).toHaveBeenCalledOnce();
  });

  it('fails an abandoned sending record when its attempt limit is exhausted', async () => {
    const ticket = event();
    const sendMail = vi.fn();
    const delivery = createTicketDelivery(db, { maxAttempts: 2, transport: { sendMail } });
    await delivery.acceptTicket(ticket);
    await db('ticket_deliveries')
      .where('event_id', ticket.eventId)
      .update({ status: 'sending', attempts: 2, retry_at: new Date(0) });
    expect(await delivery.deliverNext()).toBe(false);
    const row = await db('ticket_deliveries').where('event_id', ticket.eventId).first();
    expect(row.status).toBe('failed');
    expect(row.last_error_code).toBe('LEASE_EXPIRED');
    expect(sendMail).not.toHaveBeenCalled();
  });

  it('lets only one worker claim a delivery during its lease', async () => {
    const ticket = event();
    let release;
    const sendMail = vi.fn().mockImplementation(
      () =>
        new Promise((resolve) => {
          release = () => resolve({ accepted: [ticket.contact.email] });
        })
    );
    const first = createTicketDelivery(db, { transport: { sendMail } });
    const second = createTicketDelivery(db, { transport: { sendMail } });
    await first.acceptTicket(ticket);
    const firstRun = first.deliverNext();
    await vi.waitFor(() => expect(sendMail).toHaveBeenCalledOnce());
    const unlocked = await db.transaction((trx) =>
      trx('ticket_deliveries').where('event_id', ticket.eventId).forUpdate().skipLocked().first()
    );
    expect(unlocked?.status).toBe('sending');
    expect(await second.deliverNext()).toBe(false);
    release();
    await firstRun;
    expect((await db('ticket_deliveries').where('event_id', ticket.eventId).first()).status).toBe(
      'delivered'
    );
  });

  it.each(['accepted', 'rejected'])(
    'prevents a stale %s worker from overwriting a reclaimed attempt',
    async (outcome) => {
      const ticket = event();
      let settleFirst;
      let settleSecond;
      const firstMail = vi.fn().mockImplementation(
        () =>
          new Promise((resolve, reject) => {
            settleFirst = () =>
              outcome === 'accepted'
                ? resolve({ accepted: [ticket.contact.email] })
                : reject(new Error('SMTP unavailable'));
          })
      );
      const secondMail = vi.fn().mockImplementation(
        () =>
          new Promise((resolve) => {
            settleSecond = () => resolve({ accepted: [ticket.contact.email] });
          })
      );
      const first = createTicketDelivery(db, { transport: { sendMail: firstMail } });
      const second = createTicketDelivery(db, { transport: { sendMail: secondMail } });
      await first.acceptTicket(ticket);
      const firstRun = first.deliverNext();
      await vi.waitFor(() => expect(firstMail).toHaveBeenCalledOnce());
      await db('ticket_deliveries')
        .where('event_id', ticket.eventId)
        .update({ retry_at: new Date(0) });
      const secondRun = second.deliverNext();
      await vi.waitFor(() => expect(secondMail).toHaveBeenCalledOnce());
      if (outcome === 'accepted') {
        settleFirst();
        await firstRun;
        const active = await db('ticket_deliveries').where('event_id', ticket.eventId).first();
        expect(active.status).toBe('sending');
        expect(active.attempts).toBe(2);
        expect(active.delivered_at).toBeNull();
        settleSecond();
        await secondRun;
      } else {
        settleSecond();
        await secondRun;
        settleFirst();
        await firstRun;
      }
      const row = await db('ticket_deliveries').where('event_id', ticket.eventId).first();
      expect(row.status).toBe('delivered');
      expect(row.attempts).toBe(2);
      expect(row.last_error_code).toBeNull();
      expect(firstMail).toHaveBeenCalledOnce();
      expect(secondMail).toHaveBeenCalledOnce();
    }
  );

  it('rejects conflicting payloads for an existing event or checkout', async () => {
    const delivery = createTicketDelivery(db, { transport: { sendMail: vi.fn() } });
    const ticket = event();
    await delivery.acceptTicket(ticket);
    await expect(
      delivery.acceptTicket({ ...ticket, bookingCode: 'b'.repeat(22) })
    ).rejects.toMatchObject({ status: 409 });
    await expect(delivery.acceptTicket({ ...ticket, eventId: randomUUID() })).rejects.toMatchObject(
      { status: 409 }
    );
  });

  it('requires both the API key and scoped Ed25519 token', async () => {
    const keys = generateKeyPairSync('ed25519', {
      publicKeyEncoding: { type: 'spki', format: 'pem' },
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    });
    const privateKey = await loadPrivateKey(keys.privateKey);
    const publicKey = await loadPublicKey(keys.publicKey);
    const delivery = createTicketDelivery(db, { transport: { sendMail: vi.fn() } });
    const app = createApp({
      db,
      key: 'test-notification-key-at-least-32-bytes',
      publicKey,
      acceptTicket: delivery.acceptTicket,
    });
    const ticket = event();
    await request(app).post('/internal/v1/tickets').send(ticket).expect(401);
    const wrongScope = await signServiceToken(privateKey, {
      issuer: 'api',
      audience: 'notification',
      scope: 'payments:write',
    });
    await request(app)
      .post('/internal/v1/tickets')
      .set('authorization', 'Bearer ' + wrongScope)
      .set('x-api-key', 'test-notification-key-at-least-32-bytes')
      .send(ticket)
      .expect(401);
    const token = await signServiceToken(privateKey, {
      issuer: 'api',
      audience: 'notification',
      scope: 'tickets:send',
    });
    await request(app)
      .post('/internal/v1/tickets')
      .set('authorization', 'Bearer ' + token)
      .set('x-api-key', 'test-notification-key-at-least-32-bytes')
      .send(ticket)
      .expect(202);
    await request(app)
      .post('/internal/v1/tickets')
      .set('authorization', 'Bearer ' + token)
      .set('x-api-key', 'test-notification-key-at-least-32-bytes')
      .send({ ...ticket, bookingCode: 'b'.repeat(22) })
      .expect(409);
    expect(await db('ticket_deliveries').where('event_id', ticket.eventId)).toHaveLength(1);
  });

  it.skipIf(!process.env.MAILPIT_TEST_URL)('delivers a ticket through Mailpit', async () => {
    const ticket = event();
    const delivery = createTicketDelivery(db, { smtpHost: '127.0.0.1', smtpPort: 1025 });
    await delivery.acceptTicket(ticket);
    expect(await delivery.deliverNext()).toBe(true);
    const row = await db('ticket_deliveries').where('event_id', ticket.eventId).first();
    expect(row.status).toBe('delivered');
    expect(row.attempts).toBe(1);
    expect(row.delivered_at).not.toBeNull();
    const messages = await fetch(process.env.MAILPIT_TEST_URL + '/api/v1/messages').then(
      (response) => response.json()
    );
    const sent = messages.messages.find((message) => message.Subject.includes(ticket.bookingCode));
    expect(sent).toBeDefined();
    expect(sent.To).toEqual(
      expect.arrayContaining([expect.objectContaining({ Address: ticket.contact.email })])
    );
    const detail = await fetch(process.env.MAILPIT_TEST_URL + '/api/v1/message/' + sent.ID).then(
      (response) => response.json()
    );
    expect(detail.Text).toContain(ticket.bookingCode);
    expect(detail.Attachments).toEqual(
      expect.arrayContaining([expect.objectContaining({ FileName: 'ticket-qr.png' })])
    );
  });

  it('rolls back failed deliveries as pending while preserving delivered records', async () => {
    const failed = event();
    const delivered = event();
    await db('ticket_deliveries').insert([
      {
        event_id: failed.eventId,
        checkout_id: failed.checkoutId,
        payload: failed,
        status: 'failed',
        attempts: 5,
        delivered_at: new Date(),
      },
      {
        event_id: delivered.eventId,
        checkout_id: delivered.checkoutId,
        payload: delivered,
        status: 'delivered',
        delivered_at: new Date(),
      },
    ]);
    try {
      await deliveryFailuresMigration.down(db);
      const failedAfter = await db('ticket_deliveries').where('event_id', failed.eventId).first();
      const deliveredAfter = await db('ticket_deliveries')
        .where('event_id', delivered.eventId)
        .first();
      expect(failedAfter.status).toBe('pending');
      expect(failedAfter.attempts).toBe(0);
      expect(failedAfter.delivered_at).toBeNull();
      expect(deliveredAfter.status).toBe('delivered');
    } finally {
      await deliveryFailuresMigration.up(db);
    }
  });
});
