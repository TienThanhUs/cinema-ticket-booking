import { useEffect, useId, useRef } from 'react';
import { SEAT_BOOKING_THEME } from '../../features/seat-booking/theme.js';
import { cn } from '../../lib/utils.js';

export function Badge({ className, variant = 'neutral', ...props }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium',
        SEAT_BOOKING_THEME.badge[variant] ?? SEAT_BOOKING_THEME.badge.neutral,
        className
      )}
      {...props}
    />
  );
}

export function Alert({ className, variant = 'error', role = 'alert', ...props }) {
  return (
    <div
      role={role}
      className={cn(
        'rounded-lg border p-3.5 text-sm',
        SEAT_BOOKING_THEME.alert[variant] ?? SEAT_BOOKING_THEME.alert.info,
        className
      )}
      {...props}
    />
  );
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Xác nhận',
  cancelLabel = 'Đóng',
  onConfirm,
  onCancel,
  pending = false,
  dismissible = true,
  variant = 'danger',
}) {
  const titleId = useId();
  const descId = useId();
  const panelRef = useRef(null);
  const previousFocusRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    previousFocusRef.current = document.activeElement;

    const panel = panelRef.current;
    const focusables = panel
      ? [...panel.querySelectorAll('button:not(:disabled), [href], [tabindex]:not([tabindex="-1"])')]
      : [];
    focusables[0]?.focus();

    function handleKeyDown(event) {
      if (event.key === 'Escape' && dismissible && !pending) {
        event.preventDefault();
        onCancel?.();
        return;
      }
      if (event.key === 'Tab' && focusables.length > 0) {
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      if (previousFocusRef.current && typeof previousFocusRef.current.focus === 'function') {
        previousFocusRef.current.focus();
      }
    };
  }, [open, dismissible, pending, onCancel]);

  if (!open) return null;

  const confirmClass =
    variant === 'primary'
      ? SEAT_BOOKING_THEME.dialogConfirmPrimary
      : SEAT_BOOKING_THEME.dialogConfirmDanger;

  return (
    <div
      className={SEAT_BOOKING_THEME.dialogBackdrop}
      role={dismissible ? 'dialog' : 'alertdialog'}
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={descId}
    >
      <div ref={panelRef} className={SEAT_BOOKING_THEME.dialogPanel}>
        <h2 id={titleId} className={cn('text-lg font-semibold', SEAT_BOOKING_THEME.textPrimary)}>
          {title}
        </h2>
        <p id={descId} className={cn('mt-2 text-sm', SEAT_BOOKING_THEME.textSecondary)}>
          {description}
        </p>
        <div className="mt-6 flex flex-wrap justify-end gap-3">
          {cancelLabel && (
            <button
              type="button"
              onClick={onCancel}
              disabled={pending}
              className={SEAT_BOOKING_THEME.dialogCancel}
            >
              {cancelLabel}
            </button>
          )}
          <button type="button" onClick={onConfirm} disabled={pending} className={confirmClass}>
            {pending ? 'Đang xử lý...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
