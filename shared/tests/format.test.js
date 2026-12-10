import { describe, expect, it } from 'vitest';
import { formatCurrency, formatDate, formatDateTime } from '../src/index.js';

describe('shared formatters', () => {
  it('formats VND currency', () => {
    const formatted = formatCurrency(95000).replace(/\u00a0/g, ' ');
    expect(formatted).toBe('95.000 ₫');
  });

  it('formats date and datetime in Asia/Ho_Chi_Minh', () => {
    const utcDate = '2026-01-15T13:05:00.000Z';
    expect(formatDateTime(utcDate)).toBe('15/01/2026 20:05');
    expect(formatDate(utcDate)).toBe('15/01/2026');
  });
});
