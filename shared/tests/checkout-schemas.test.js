import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  bookingLookup,
  checkoutInput,
  concessionInput,
  pagination,
  paymentInput,
} from '../src/index.js';

const valid = {
  holdId: randomUUID(),
  items: [],
  contact: { name: 'Guest', email: 'guest@example.test' },
  expectedTotal: 1000,
};

describe('checkout schemas', () => {
  it('allows checkout without concessions', () =>
    expect(checkoutInput.safeParse(valid).success).toBe(true));
  it('requires a valid email', () =>
    expect(
      checkoutInput.safeParse({ ...valid, contact: { name: 'Guest', email: '' } }).success
    ).toBe(false));
  it('rejects duplicate concessions', () => {
    const item = { concessionId: randomUUID(), quantity: 1 };
    expect(checkoutInput.safeParse({ ...valid, items: [item, item] }).success).toBe(false);
  });
  it('enforces quantity limits', () =>
    expect(
      checkoutInput.safeParse({
        ...valid,
        items: [{ concessionId: randomUUID(), quantity: 21 }],
      }).success
    ).toBe(false));
  it('enforces integral VND prices', () =>
    expect(concessionInput.safeParse({ name: 'Popcorn', price: 1.2 }).success).toBe(false));
  it('forbids unexpected concession fields', () =>
    expect(
      concessionInput.safeParse({ name: 'Popcorn', price: 12000, role: 'admin' }).success
    ).toBe(false));
  it('limits page size and sort fields', () => {
    expect(pagination.safeParse({ pageSize: 101 }).success).toBe(false);
    expect(pagination.safeParse({ sort: 'active' }).success).toBe(false);
  });
  it('validates booking code format', () =>
    expect(bookingLookup.safeParse({ code: 'short' }).success).toBe(false));
  it('rejects unexpected simulation outcomes', () =>
    expect(
      paymentInput.safeParse({
        attemptId: randomUUID(),
        checkoutId: randomUUID(),
        amount: 100,
        expiresAt: new Date().toISOString(),
        outcome: 'refunded',
      }).success
    ).toBe(false));
});
