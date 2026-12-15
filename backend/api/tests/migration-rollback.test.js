import { describe, expect, it } from 'vitest';
import { down as rollbackCheckoutAdapter } from '../migrations/202612140001_seat_booking_checkout_adapter.js';
import { down as rollbackCheckins } from '../migrations/202612140002_booking_checkins.js';

function migrationKnex({ longBookingCode, paymentHold, recordedCheckin, assignedCinema } = {}) {
  const schemaChanges = [];
  const knex = (tableName) => {
    const query = {
      whereRaw() {
        return query;
      },
      where() {
        return query;
      },
      whereNotNull() {
        return query;
      },
      async first() {
        return {
          bookings: longBookingCode ? { booking_code: longBookingCode } : undefined,
          seat_holds: paymentHold ? { id: 'payment-hold' } : undefined,
          booking_checkins: recordedCheckin ? { booking_id: 'checked-in-booking' } : undefined,
          showtimes: assignedCinema ? { id: 'assigned-showtime' } : undefined,
        }[tableName];
      },
    };
    return query;
  };
  knex.schema = {
    async alterTable(tableName, callback) {
      schemaChanges.push(`alter:${tableName}`);
      callback({ dropColumn: (columnName) => schemaChanges.push(`drop-column:${columnName}`) });
    },
    async dropTableIfExists(tableName) {
      schemaChanges.push(`drop-table:${tableName}`);
    },
  };
  knex.raw = async () => {
    schemaChanges.push('raw');
  };
  return { knex, schemaChanges };
}

describe('migration rollback data safety', () => {
  it('refuses to shorten booking codes before changing schema', async () => {
    const { knex, schemaChanges } = migrationKnex({ longBookingCode: 'ABCDEFGHIJKLMNOPQRSTUV' });

    await expect(rollbackCheckoutAdapter(knex)).rejects.toThrow(
      'booking codes longer than 20 characters exist'
    );
    expect(schemaChanges).toEqual([]);
  });

  it('refuses to restore the hold status constraint while payment holds exist', async () => {
    const { knex, schemaChanges } = migrationKnex({ paymentHold: true });

    await expect(rollbackCheckoutAdapter(knex)).rejects.toThrow(
      "seat holds with status 'payment' exist"
    );
    expect(schemaChanges).toEqual([]);
  });

  it('refuses to drop recorded check-in history before changing schema', async () => {
    const { knex, schemaChanges } = migrationKnex({ recordedCheckin: true });

    await expect(rollbackCheckins(knex)).rejects.toThrow('recorded check-ins exist');
    expect(schemaChanges).toEqual([]);
  });

  it('refuses to drop cinema assignments before changing schema', async () => {
    const { knex, schemaChanges } = migrationKnex({ assignedCinema: true });

    await expect(rollbackCheckins(knex)).rejects.toThrow('showtimes have cinema assignments');
    expect(schemaChanges).toEqual([]);
  });
});
