export const BOOKING_STATUS_META = {
  pending: { label: 'Chờ thanh toán', variant: 'warning' },
  paid: { label: 'Đã thanh toán', variant: 'success' },
  cancelled: { label: 'Đã hủy', variant: 'destructive' },
  expired: { label: 'Đã hết hạn', variant: 'secondary' },
};

export const FORMAT_LABELS = {
  '2d': '2D',
  '3d': '3D',
  imax: 'IMAX',
};

export const SEAT_TYPE_LABELS = {
  standard: 'Thường',
  vip: 'VIP',
  couple: 'Ghế đôi',
};

export function getCancelBlockReason(booking, nowMs = Date.now()) {
  if (!booking) return 'Không tìm thấy đơn đặt chỗ.';
  if (booking.checkedInAt) {
    return 'Vé đã được soát check-in, không thể hủy.';
  }
  if (booking.status === 'cancelled') {
    return 'Đơn đặt chỗ này đã được hủy trước đó.';
  }
  if (booking.status === 'expired') {
    return 'Đơn đặt chỗ đã hết hạn thanh toán nên không thể hủy.';
  }
  if (booking.status !== 'pending' && booking.status !== 'paid') {
    return 'Đơn đặt chỗ không ở trạng thái có thể hủy.';
  }
  const showtime = booking.showtime;
  const startsMs = showtime?.startsAt ? Date.parse(showtime.startsAt) : NaN;
  if (
    !showtime ||
    ['started', 'completed'].includes(showtime.status) ||
    !Number.isFinite(startsMs) ||
    startsMs <= nowMs
  ) {
    return 'Suất chiếu đã bắt đầu, không thể hủy vé.';
  }
  return null;
}
