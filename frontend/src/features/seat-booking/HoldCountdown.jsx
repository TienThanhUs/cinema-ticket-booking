import { useEffect, useState } from 'react';
import { AlertTriangle, Clock } from 'lucide-react';
import { cn } from '@/lib/utils';
import { SEAT_BOOKING_THEME } from './theme.js';

function getRemainingSeconds(expiresAt) {
  const diff = Math.floor((Date.parse(expiresAt) - Date.now()) / 1000);
  return Math.max(0, diff);
}

export function HoldCountdown({ expiresAt, onExpire }) {
  const [secondsLeft, setSecondsLeft] = useState(() => getRemainingSeconds(expiresAt));

  useEffect(() => {
    setSecondsLeft(getRemainingSeconds(expiresAt));
    const timer = setInterval(() => {
      const next = getRemainingSeconds(expiresAt);
      setSecondsLeft(next);
      if (next <= 0) {
        clearInterval(timer);
        onExpire?.();
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [expiresAt, onExpire]);

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const secs = String(secondsLeft % 60).padStart(2, '0');
  const isWarning = secondsLeft > 0 && secondsLeft < 60;

  return (
    <div
      className={cn(
        'inline-flex items-center gap-2 rounded-none border px-3 py-2 text-sm font-medium tabular-nums',
        isWarning ? SEAT_BOOKING_THEME.countdownWarning : SEAT_BOOKING_THEME.countdownNormal
      )}
      aria-live="polite"
    >
      {isWarning ? (
        <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
      ) : (
        <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
      )}
      <span>
        {isWarning ? 'Sắp hết giờ giữ ghế' : 'Thời gian giữ ghế'}: {mins}:{secs}
      </span>
    </div>
  );
}
