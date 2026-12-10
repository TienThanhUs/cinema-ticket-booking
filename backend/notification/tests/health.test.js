import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';

describe('GET /health', () => {
  it('returns ok status for notification', async () => {
    const app = createApp();
    const res = await request(app).get('/health').set('x-request-id', 'smoke-test-1');

    expect(res.status).toBe(200);
    expect(res.headers['x-request-id']).toBe('smoke-test-1');
    expect(res.body).toEqual({ status: 'ok', service: 'notification' });
  });
});
