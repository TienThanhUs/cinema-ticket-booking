import { describe, expect, it } from 'vitest';
import {
  calculateBookingTotal,
  canCancelBooking,
  resolveSeatDisplayStatus,
  validateSeatSelectionRules,
} from '../src/modules/seat-booking/rules.js';

function makeRowSeats(rowLabel, count, { type = 'standard', couple = false, statusMap = {}, blockedSet = new Set() } = {}) {
  return Array.from({ length: count }, (_, idx) => {
    const col = idx + 1;
    const code = `${rowLabel}${col}`;
    const pairIdx = Math.ceil(col / 2);
    return {
      id: `seat-${code}`,
      seatCode: code,
      rowLabel,
      colNumber: col,
      seatType: couple ? 'couple' : type,
      coupleGroup: couple ? `${rowLabel}${pairIdx * 2 - 1}-${rowLabel}${pairIdx * 2}` : null,
      isBlocked: blockedSet.has(code),
      status: blockedSet.has(code) ? 'booked' : statusMap[code] ?? 'available',
    };
  });
}

describe('seat-booking pure rules', () => {
  describe('validateSeatSelectionRules', () => {
    it('allows contiguous standard seats without leaving a single-seat gap', () => {
      const seats = makeRowSeats('A', 6);
      const res = validateSeatSelectionRules({
        seats,
        selectedSeatIds: ['seat-A1', 'seat-A2'],
        maxSeatsPerHold: 8,
      });
      expect(res).toEqual({ valid: true });
    });

    it('rejects leaving a single empty seat at the left edge', () => {
      const seats = makeRowSeats('A', 6);
      const res = validateSeatSelectionRules({
        seats,
        selectedSeatIds: ['seat-A2', 'seat-A3'],
        maxSeatsPerHold: 8,
      });
      expect(res.valid).toBe(false);
      expect(res.code).toBe('SINGLE_SEAT_GAP');
    });

    it('rejects leaving a single empty seat at the right edge', () => {
      const seats = makeRowSeats('A', 6);
      const res = validateSeatSelectionRules({
        seats,
        selectedSeatIds: ['seat-A4', 'seat-A5'],
        maxSeatsPerHold: 8,
      });
      expect(res.valid).toBe(false);
      expect(res.code).toBe('SINGLE_SEAT_GAP');
    });

    it('rejects leaving a single empty seat between two selected seats', () => {
      const seats = makeRowSeats('A', 6);
      const res = validateSeatSelectionRules({
        seats,
        selectedSeatIds: ['seat-A1', 'seat-A3'],
        maxSeatsPerHold: 8,
      });
      expect(res.valid).toBe(false);
      expect(res.code).toBe('SINGLE_SEAT_GAP');
    });

    it('rejects leaving a single empty seat between an existing booked seat and a selected seat', () => {
      const seats = makeRowSeats('A', 6, { statusMap: { A1: 'booked' } });
      const res = validateSeatSelectionRules({
        seats,
        selectedSeatIds: ['seat-A3'],
        maxSeatsPerHold: 8,
      });
      expect(res.valid).toBe(false);
      expect(res.code).toBe('SINGLE_SEAT_GAP');
    });

    it('allows selecting elsewhere in a row that already had an isolated empty seat', () => {
      const seats = makeRowSeats('A', 7, { statusMap: { A1: 'booked', A3: 'booked' } });
      const res = validateSeatSelectionRules({
        seats,
        selectedSeatIds: ['seat-A6', 'seat-A7'],
        maxSeatsPerHold: 8,
      });
      expect(res).toEqual({ valid: true });
    });

    it('rejects selecting only one seat of a couple pair', () => {
      const seats = makeRowSeats('H', 4, { couple: true });
      const res = validateSeatSelectionRules({
        seats,
        selectedSeatIds: ['seat-H1'],
        maxSeatsPerHold: 8,
      });
      expect(res.valid).toBe(false);
      expect(res.code).toBe('COUPLE_PAIR_REQUIRED');
    });

    it('allows selecting both seats of a couple pair', () => {
      const seats = makeRowSeats('H', 4, { couple: true });
      const res = validateSeatSelectionRules({
        seats,
        selectedSeatIds: ['seat-H1', 'seat-H2'],
        maxSeatsPerHold: 8,
      });
      expect(res).toEqual({ valid: true });
    });

    it('rejects exceeding maxSeatsPerHold', () => {
      const seats = makeRowSeats('A', 10);
      const res = validateSeatSelectionRules({
        seats,
        selectedSeatIds: ['seat-A1', 'seat-A2', 'seat-A3', 'seat-A4'],
        maxSeatsPerHold: 3,
      });
      expect(res.valid).toBe(false);
      expect(res.code).toBe('MAX_SEATS_EXCEEDED');
    });

    it('rejects blocked or unavailable seats', () => {
      const seats = makeRowSeats('A', 4, { blockedSet: new Set(['A1']) });
      const res = validateSeatSelectionRules({
        seats,
        selectedSeatIds: ['seat-A1'],
        maxSeatsPerHold: 8,
      });
      expect(res.valid).toBe(false);
      expect(res.code).toBe('SEAT_UNAVAILABLE');
    });

    it('rejects duplicate seatIds and empty selections', () => {
      const seats = makeRowSeats('A', 4);
      expect(
        validateSeatSelectionRules({
          seats,
          selectedSeatIds: ['seat-A1', 'seat-A1'],
          maxSeatsPerHold: 8,
        }).code
      ).toBe('DUPLICATE_SEATS');
      expect(
        validateSeatSelectionRules({
          seats,
          selectedSeatIds: [],
          maxSeatsPerHold: 8,
        }).code
      ).toBe('EMPTY_SELECTION');
    });
  });

  describe('resolveSeatDisplayStatus', () => {
    const now = new Date('2026-12-20T10:00:00.000Z');

    it('returns booked for blocked or paid seats', () => {
      expect(resolveSeatDisplayStatus({ isBlocked: true, now })).toBe('booked');
      expect(resolveSeatDisplayStatus({ isBlocked: false, activeBookingStatus: 'paid', now })).toBe('booked');
    });

    it('returns held for non-expired hold or pending booking and available once expired', () => {
      const future = new Date('2026-12-20T10:05:00.000Z');
      const past = new Date('2026-12-20T09:55:00.000Z');

      expect(resolveSeatDisplayStatus({ activeHoldExpiresAt: future, now })).toBe('held');
      expect(resolveSeatDisplayStatus({ activeHoldExpiresAt: past, now })).toBe('available');
      expect(
        resolveSeatDisplayStatus({ activeBookingStatus: 'pending', activeBookingExpiresAt: future, now })
      ).toBe('held');
      expect(
        resolveSeatDisplayStatus({ activeBookingStatus: 'pending', activeBookingExpiresAt: past, now })
      ).toBe('available');
    });
  });

  describe('calculateBookingTotal & canCancelBooking', () => {
    it('calculates seat subtotal and optional extra items subtotal', () => {
      expect(calculateBookingTotal({ seatPrices: [75000, 95000] })).toEqual({
        seatsSubtotal: 170000,
        extrasSubtotal: 0,
        totalAmount: 170000,
      });
      expect(
        calculateBookingTotal({
          seatPrices: [75000, 75000],
          extraItems: [{ unitPrice: 45000, quantity: 2 }],
        })
      ).toEqual({
        seatsSubtotal: 150000,
        extrasSubtotal: 90000,
        totalAmount: 240000,
      });
      expect(() => calculateBookingTotal({ seatPrices: [] })).toThrow();
    });

    it('enforces cancellation cutoff policy and status', () => {
      const startsAt = new Date('2026-12-20T12:00:00.000Z');
      expect(
        canCancelBooking({
          status: 'paid',
          startsAt,
          cutoffMinutes: 60,
          now: new Date('2026-12-20T10:30:00.000Z'),
        }).allowed
      ).toBe(true);
      expect(
        canCancelBooking({
          status: 'paid',
          startsAt,
          cutoffMinutes: 60,
          now: new Date('2026-12-20T11:30:00.000Z'),
        }).allowed
      ).toBe(false);
      expect(
        canCancelBooking({
          status: 'cancelled',
          startsAt,
          cutoffMinutes: 60,
          now: new Date('2026-12-20T08:00:00.000Z'),
        }).allowed
      ).toBe(false);
    });
  });
});
