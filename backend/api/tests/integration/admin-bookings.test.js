import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import {
  canAdminCancelBooking,
  createInMemoryAdminBookingsRepository,
} from '../../src/modules/admin-bookings/admin-bookings.repository.js';
import { createInMemoryAuthRepository } from '../../src/modules/auth/auth.repository.js';
import { createInMemoryUsersRepository } from '../../src/modules/users/users.repository.js';
import { signAccessToken } from '../../src/utils/jwt.js';

const CINEMA_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const CINEMA_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

const BOOKING_PAID_FUTURE_A = '30000000-0000-4000-8000-000000000001';
const BOOKING_PENDING_FUTURE_B = '30000000-0000-4000-8000-000000000002';
const BOOKING_CHECKED_IN_A = '30000000-0000-4000-8000-000000000003';
const BOOKING_STARTED_TIME_A = '30000000-0000-4000-8000-000000000004';
const BOOKING_EXPIRED_B = '30000000-0000-4000-8000-000000000005';
const BOOKING_STARTED_STATUS_A = '30000000-0000-4000-8000-000000000006';

function buildFixtureBookings() {
  const now = Date.now();
  const futureTomorrow = new Date(now + 24 * 60 * 60 * 1000).toISOString();
  const futureNextWeek = new Date(now + 7 * 24 * 60 * 60 * 1000).toISOString();
  const pastOneHour = new Date(now - 60 * 60 * 1000).toISOString();

  return [
    {
      id: BOOKING_PAID_FUTURE_A,
      bookingCode: 'PAID_FUTURE_A_000000001',
      status: 'paid',
      totalAmount: 240000,
      customerName: 'Nguyễn Văn An',
      customerEmail: 'an.nguyen@example.com',
      customerPhone: '0901111111',
      createdAt: new Date(now - 2 * 60 * 60 * 1000).toISOString(),
      expiresAt: new Date(now - 90 * 60 * 1000).toISOString(),
      paidAt: new Date(now - 110 * 60 * 1000).toISOString(),
      cancelledAt: null,
      cancellationReason: null,
      checkedInAt: null,
      checkedInBy: null,
      showtime: {
        id: '40000000-0000-4000-8000-000000000001',
        movieId: '22222222-2222-4222-8222-222222222201',
        movieTitle: 'Đào, Phở và Piano',
        cinemaId: CINEMA_A,
        cinemaName: 'CGV Vincom Đồng Khởi',
        screenName: 'Phòng IMAX 01',
        format: 'imax',
        startsAt: futureTomorrow,
        status: 'on_sale',
      },
      seats: [
        { seatCode: 'E5', seatType: 'vip', unitPrice: 120000, isActive: true },
        { seatCode: 'E6', seatType: 'vip', unitPrice: 120000, isActive: true },
      ],
    },
    {
      id: BOOKING_PENDING_FUTURE_B,
      bookingCode: 'PEND_FUTURE_B_000000002',
      status: 'pending',
      totalAmount: 180000,
      customerName: 'Trần Thị Bình',
      customerEmail: 'binh.tran@example.com',
      customerPhone: '0902222222',
      createdAt: new Date(now - 5 * 60 * 1000).toISOString(),
      expiresAt: new Date(now + 10 * 60 * 1000).toISOString(),
      paidAt: null,
      cancelledAt: null,
      cancellationReason: null,
      checkedInAt: null,
      checkedInBy: null,
      showtime: {
        id: '40000000-0000-4000-8000-000000000002',
        movieId: '22222222-2222-4222-8222-222222222202',
        movieTitle: 'Mai',
        cinemaId: CINEMA_B,
        cinemaName: 'CGV Sư Vạn Hạnh',
        screenName: 'Phòng 03',
        format: '2d',
        startsAt: futureNextWeek,
        status: 'on_sale',
      },
      seats: [
        { seatCode: 'C1', seatType: 'standard', unitPrice: 90000, isActive: true },
        { seatCode: 'C2', seatType: 'standard', unitPrice: 90000, isActive: true },
      ],
    },
    {
      id: BOOKING_CHECKED_IN_A,
      bookingCode: 'CHKIN_FUTURE_A_00000003',
      status: 'paid',
      totalAmount: 100000,
      customerName: 'Lê Hoàng Cường',
      customerEmail: 'cuong.le@example.com',
      customerPhone: '0903333333',
      createdAt: new Date(now - 3 * 60 * 60 * 1000).toISOString(),
      expiresAt: new Date(now - 170 * 60 * 1000).toISOString(),
      paidAt: new Date(now - 175 * 60 * 1000).toISOString(),
      cancelledAt: null,
      cancellationReason: null,
      checkedInAt: new Date(now - 10 * 60 * 1000).toISOString(),
      checkedInBy: '10000000-0000-4000-8000-000000000003',
      showtime: {
        id: '40000000-0000-4000-8000-000000000001',
        movieId: '22222222-2222-4222-8222-222222222201',
        movieTitle: 'Đào, Phở và Piano',
        cinemaId: CINEMA_A,
        cinemaName: 'CGV Vincom Đồng Khởi',
        screenName: 'Phòng IMAX 01',
        format: 'imax',
        startsAt: futureTomorrow,
        status: 'on_sale',
      },
      seats: [{ seatCode: 'A1', seatType: 'standard', unitPrice: 100000, isActive: true }],
    },
    {
      id: BOOKING_STARTED_TIME_A,
      bookingCode: 'START_TIME_A_0000000004',
      status: 'paid',
      totalAmount: 150000,
      customerName: 'Phạm Minh Dũng',
      customerEmail: 'dung.pham@example.com',
      customerPhone: '0904444444',
      createdAt: new Date(now - 5 * 60 * 60 * 1000).toISOString(),
      expiresAt: new Date(now - 290 * 60 * 1000).toISOString(),
      paidAt: new Date(now - 295 * 60 * 1000).toISOString(),
      cancelledAt: null,
      cancellationReason: null,
      checkedInAt: null,
      checkedInBy: null,
      showtime: {
        id: '40000000-0000-4000-8000-000000000003',
        movieId: '22222222-2222-4222-8222-222222222201',
        movieTitle: 'Đào, Phở và Piano',
        cinemaId: CINEMA_A,
        cinemaName: 'CGV Vincom Đồng Khởi',
        screenName: 'Phòng IMAX 01',
        format: 'imax',
        startsAt: pastOneHour,
        status: 'on_sale',
      },
      seats: [{ seatCode: 'B2', seatType: 'standard', unitPrice: 150000, isActive: true }],
    },
    {
      id: BOOKING_EXPIRED_B,
      bookingCode: 'EXPIRED_B_0000000000005',
      status: 'expired',
      totalAmount: 90000,
      customerName: 'Võ Thị Em',
      customerEmail: 'em.vo@example.com',
      customerPhone: '0905555555',
      createdAt: new Date(now - 6 * 60 * 60 * 1000).toISOString(),
      expiresAt: new Date(now - 5 * 60 * 60 * 1000).toISOString(),
      paidAt: null,
      cancelledAt: null,
      cancellationReason: null,
      checkedInAt: null,
      checkedInBy: null,
      showtime: {
        id: '40000000-0000-4000-8000-000000000002',
        movieId: '22222222-2222-4222-8222-222222222202',
        movieTitle: 'Mai',
        cinemaId: CINEMA_B,
        cinemaName: 'CGV Sư Vạn Hạnh',
        screenName: 'Phòng 03',
        format: '2d',
        startsAt: futureNextWeek,
        status: 'on_sale',
      },
      seats: [{ seatCode: 'D1', seatType: 'standard', unitPrice: 90000, isActive: false }],
    },
    {
      id: BOOKING_STARTED_STATUS_A,
      bookingCode: 'START_STAT_A_0000000006',
      status: 'paid',
      totalAmount: 200000,
      customerName: 'Đặng Văn Phong',
      customerEmail: 'phong.dang@example.com',
      customerPhone: '0906666666',
      createdAt: new Date(now - 4 * 60 * 60 * 1000).toISOString(),
      expiresAt: new Date(now - 230 * 60 * 1000).toISOString(),
      paidAt: new Date(now - 235 * 60 * 1000).toISOString(),
      cancelledAt: null,
      cancellationReason: null,
      checkedInAt: null,
      checkedInBy: null,
      showtime: {
        id: '40000000-0000-4000-8000-000000000004',
        movieId: '22222222-2222-4222-8222-222222222201',
        movieTitle: 'Đào, Phở và Piano',
        cinemaId: CINEMA_A,
        cinemaName: 'CGV Vincom Đồng Khởi',
        screenName: 'Phòng IMAX 01',
        format: 'imax',
        startsAt: futureTomorrow,
        status: 'started',
      },
      seats: [{ seatCode: 'F1', seatType: 'vip', unitPrice: 200000, isActive: true }],
    },
  ];
}

describe('Admin Bookings API integration & RBAC', () => {
  let app;
  let adminBookingsRepo;
  let adminToken;
  let managerAToken;
  let managerNoCinemaToken;
  let staffToken;
  let customerToken;

  beforeEach(async () => {
    const authRepo = createInMemoryAuthRepository();
    const usersRepo = createInMemoryUsersRepository({ sharedStore: authRepo._store });
    adminBookingsRepo = createInMemoryAdminBookingsRepository(buildFixtureBookings());

    app = createApp({ authRepo, usersRepo, adminBookingsRepo, globalRateLimitMax: 500 });

    adminToken = await signAccessToken({
      id: '10000000-0000-4000-8000-000000000001',
      role: 'admin',
      cinemaId: null,
      email: 'admin@cinema.vn',
    });
    managerAToken = await signAccessToken({
      id: '10000000-0000-4000-8000-000000000002',
      role: 'manager',
      cinemaId: CINEMA_A,
      email: 'manager@cinema.vn',
    });
    managerNoCinemaToken = await signAccessToken({
      id: '10000000-0000-4000-8000-000000000009',
      role: 'manager',
      cinemaId: null,
      email: 'manager-unassigned@cinema.vn',
    });
    staffToken = await signAccessToken({
      id: '10000000-0000-4000-8000-000000000003',
      role: 'staff',
      cinemaId: CINEMA_A,
      email: 'staff@cinema.vn',
    });
    customerToken = await signAccessToken({
      id: '10000000-0000-4000-8000-000000000004',
      role: 'customer',
      cinemaId: null,
      email: 'customer@cinema.vn',
    });
  });

  it('enforces RBAC: blocks unauthenticated (401), staff/customer (403), and manager without cinemaId (403)', async () => {
    const unauth = await request(app).get('/api/v1/admin/bookings');
    expect(unauth.status).toBe(401);

    const staffRes = await request(app)
      .get('/api/v1/admin/bookings')
      .set('Authorization', `Bearer ${staffToken}`);
    expect(staffRes.status).toBe(403);

    const customerRes = await request(app)
      .get('/api/v1/admin/bookings')
      .set('Authorization', `Bearer ${customerToken}`);
    expect(customerRes.status).toBe(403);

    const unassignedManagerRes = await request(app)
      .get('/api/v1/admin/bookings')
      .set('Authorization', `Bearer ${managerNoCinemaToken}`);
    expect(unassignedManagerRes.status).toBe(403);
    expect(unassignedManagerRes.body.code).toBe('CINEMA_SCOPE_MISSING');
  });

  it('lists bookings for admin with pagination, search, status, cinemaId, showtime date range, and sorting', async () => {
    const page1 = await request(app)
      .get('/api/v1/admin/bookings?page=1&pageSize=2&sort=totalAmount&order=desc')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(page1.status).toBe(200);
    expect(page1.headers['cache-control']).toContain('no-store');
    expect(page1.body.data).toHaveLength(2);
    expect(page1.body.meta).toEqual({ page: 1, pageSize: 2, total: 6, totalPages: 3 });
    expect(page1.body.data[0].totalAmount).toBe(240000);

    const bySearch = await request(app)
      .get('/api/v1/admin/bookings?q=0902222222')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(bySearch.status).toBe(200);
    expect(bySearch.body.data).toHaveLength(1);
    expect(bySearch.body.data[0].id).toBe(BOOKING_PENDING_FUTURE_B);

    const byCinemaAndStatus = await request(app)
      .get(`/api/v1/admin/bookings?cinemaId=${CINEMA_B}&status=expired`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(byCinemaAndStatus.status).toBe(200);
    expect(byCinemaAndStatus.body.data).toHaveLength(1);
    expect(byCinemaAndStatus.body.data[0].id).toBe(BOOKING_EXPIRED_B);

    const nextWeekIso = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toLocaleDateString('sv-SE', {
      timeZone: 'Asia/Ho_Chi_Minh',
    });
    const byShowtimeDate = await request(app)
      .get(`/api/v1/admin/bookings?dateFrom=${nextWeekIso}&dateTo=${nextWeekIso}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(byShowtimeDate.status).toBe(200);
    expect(byShowtimeDate.body.data.every((item) => item.showtime.cinemaId === CINEMA_B)).toBe(
      true
    );
    expect(byShowtimeDate.body.data).toHaveLength(2);
  });

  it('validates query and param inputs (422) and returns 404 for unknown booking id', async () => {
    const invertedDates = await request(app)
      .get('/api/v1/admin/bookings?dateFrom=2026-12-25&dateTo=2026-12-20')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(invertedDates.status).toBe(422);

    const badUuid = await request(app)
      .get('/api/v1/admin/bookings/not-a-uuid')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(badUuid.status).toBe(422);

    const missing = await request(app)
      .get('/api/v1/admin/bookings/99999999-9999-4999-8999-999999999999')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(missing.status).toBe(404);
  });

  it('scopes manager automatically to their cinema and blocks cross-cinema list, detail, and cancel (403)', async () => {
    const ownList = await request(app)
      .get('/api/v1/admin/bookings')
      .set('Authorization', `Bearer ${managerAToken}`);
    expect(ownList.status).toBe(200);
    expect(ownList.body.data).toHaveLength(4);
    expect(ownList.body.data.every((item) => item.showtime.cinemaId === CINEMA_A)).toBe(true);

    const crossList = await request(app)
      .get(`/api/v1/admin/bookings?cinemaId=${CINEMA_B}`)
      .set('Authorization', `Bearer ${managerAToken}`);
    expect(crossList.status).toBe(403);
    expect(crossList.body.code).toBe('CINEMA_SCOPE_FORBIDDEN');

    const ownDetail = await request(app)
      .get(`/api/v1/admin/bookings/${BOOKING_PAID_FUTURE_A}`)
      .set('Authorization', `Bearer ${managerAToken}`);
    expect(ownDetail.status).toBe(200);
    expect(ownDetail.body.data.seats).toHaveLength(2);

    const crossDetail = await request(app)
      .get(`/api/v1/admin/bookings/${BOOKING_PENDING_FUTURE_B}`)
      .set('Authorization', `Bearer ${managerAToken}`);
    expect(crossDetail.status).toBe(403);
    expect(crossDetail.body.code).toBe('CINEMA_SCOPE_FORBIDDEN');

    const crossCancel = await request(app)
      .post(`/api/v1/admin/bookings/${BOOKING_PENDING_FUTURE_B}/cancel`)
      .set('Authorization', `Bearer ${managerAToken}`)
      .send({ reason: 'Thử hủy rạp khác' });
    expect(crossCancel.status).toBe(403);
    expect(crossCancel.body.code).toBe('CINEMA_SCOPE_FORBIDDEN');
  });

  it('allows admin and scoped manager to cancel eligible bookings and releases seats', async () => {
    const cancelPaid = await request(app)
      .post(`/api/v1/admin/bookings/${BOOKING_PAID_FUTURE_A}/cancel`)
      .set('Authorization', `Bearer ${managerAToken}`)
      .send({ reason: 'Khách yêu cầu hủy tại quầy' });

    expect(cancelPaid.status).toBe(200);
    expect(cancelPaid.body.data).toMatchObject({
      id: BOOKING_PAID_FUTURE_A,
      status: 'cancelled',
      cancellationReason: 'Khách yêu cầu hủy tại quầy',
    });
    expect(cancelPaid.body.data.cancelledAt).toBeTruthy();

    const stored = adminBookingsRepo._store.get(BOOKING_PAID_FUTURE_A);
    expect(stored.seats.every((seat) => seat.isActive === false)).toBe(true);

    const cancelAgain = await request(app)
      .post(`/api/v1/admin/bookings/${BOOKING_PAID_FUTURE_A}/cancel`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({});
    expect(cancelAgain.status).toBe(409);

    const cancelPending = await request(app)
      .post(`/api/v1/admin/bookings/${BOOKING_PENDING_FUTURE_B}/cancel`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({});
    expect(cancelPending.status).toBe(200);
    expect(cancelPending.body.data.cancellationReason).toBeNull();
  });

  it('blocks cancellation when ticket is checked in, expired, or showtime has already started (409)', async () => {
    const checkedInRes = await request(app)
      .post(`/api/v1/admin/bookings/${BOOKING_CHECKED_IN_A}/cancel`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: 'Hủy vé đã soát' });
    expect(checkedInRes.status).toBe(409);
    expect(checkedInRes.body.detail).toContain('check-in');

    const startedTimeRes = await request(app)
      .post(`/api/v1/admin/bookings/${BOOKING_STARTED_TIME_A}/cancel`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({});
    expect(startedTimeRes.status).toBe(409);
    expect(startedTimeRes.body.detail).toContain('bắt đầu');

    const startedStatusRes = await request(app)
      .post(`/api/v1/admin/bookings/${BOOKING_STARTED_STATUS_A}/cancel`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({});
    expect(startedStatusRes.status).toBe(409);
    expect(startedStatusRes.body.detail).toContain('bắt đầu');

    const expiredRes = await request(app)
      .post(`/api/v1/admin/bookings/${BOOKING_EXPIRED_B}/cancel`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({});
    expect(expiredRes.status).toBe(409);
  });

  it('evaluates pure canAdminCancelBooking rules accurately', () => {
    const now = new Date('2026-12-20T12:00:00Z');
    const future = new Date('2026-12-20T12:01:00Z');
    const past = new Date('2026-12-20T12:00:00Z');

    expect(
      canAdminCancelBooking({
        status: 'paid',
        showtimeStatus: 'on_sale',
        startsAt: future,
        checkedInAt: null,
        now,
      })
    ).toEqual({ allowed: true });

    expect(
      canAdminCancelBooking({
        status: 'paid',
        showtimeStatus: 'on_sale',
        startsAt: past,
        checkedInAt: null,
        now,
      }).allowed
    ).toBe(false);

    expect(
      canAdminCancelBooking({
        status: 'paid',
        showtimeStatus: 'completed',
        startsAt: future,
        checkedInAt: null,
        now,
      }).allowed
    ).toBe(false);

    expect(
      canAdminCancelBooking({
        status: 'paid',
        showtimeStatus: 'on_sale',
        startsAt: future,
        checkedInAt: '2026-12-20T11:30:00Z',
        now,
      }).allowed
    ).toBe(false);

    expect(
      canAdminCancelBooking({
        status: 'pending',
        expiresAt: past,
        showtimeStatus: 'on_sale',
        startsAt: future,
        checkedInAt: null,
        now,
      }).allowed
    ).toBe(false);
  });

  it('matches overdue pending bookings under status=expired and excludes them from status=pending', async () => {
    const now = Date.now();
    const overduePendingId = '30000000-0000-4000-8000-000000000099';
    adminBookingsRepo._store.set(overduePendingId, {
      id: overduePendingId,
      bookingCode: 'OVERDUE_PEND_0000000099',
      status: 'pending',
      totalAmount: 120000,
      customerName: 'Nguyễn Quá Hạn',
      customerEmail: 'overdue@example.com',
      customerPhone: '0909999999',
      createdAt: new Date(now - 2 * 60 * 60 * 1000).toISOString(),
      expiresAt: new Date(now - 60 * 60 * 1000).toISOString(),
      paidAt: null,
      cancelledAt: null,
      cancellationReason: null,
      checkedInAt: null,
      checkedInBy: null,
      showtime: {
        id: '40000000-0000-4000-8000-000000000001',
        movieId: '22222222-2222-4222-8222-222222222201',
        movieTitle: 'Đào, Phở và Piano (IMAX)',
        cinemaId: CINEMA_A,
        cinemaName: 'CGV Vincom Đồng Khởi',
        screenName: 'Phòng IMAX 01',
        format: 'imax',
        startsAt: new Date(now + 24 * 60 * 60 * 1000).toISOString(),
        status: 'on_sale',
      },
      seats: [{ seatCode: 'G1', seatType: 'standard', unitPrice: 120000, isActive: true }],
    });

    const expiredRes = await request(app)
      .get('/api/v1/admin/bookings?status=expired')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(expiredRes.status).toBe(200);
    expect(expiredRes.body.data.map((item) => item.id).sort()).toEqual(
      [BOOKING_EXPIRED_B, overduePendingId].sort()
    );

    const pendingRes = await request(app)
      .get('/api/v1/admin/bookings?status=pending')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(pendingRes.status).toBe(200);
    expect(pendingRes.body.data.map((item) => item.id)).toEqual([BOOKING_PENDING_FUTURE_B]);

    const cancelOverdueRes = await request(app)
      .post(`/api/v1/admin/bookings/${overduePendingId}/cancel`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({});
    expect(cancelOverdueRes.status).toBe(409);
    expect(cancelOverdueRes.body.detail).toContain('hết hạn');
  });
});
