// Centralized Tailwind class map for the seat-booking feature (60-30-10 neutral/surface/accent).
// Replace these tokens in one place when migrating to global CSS theme variables.

export const SEAT_BOOKING_THEME = {
  // 60% neutral page & text hierarchy (WCAG AA >= 4.5:1)
  textPrimary: 'text-slate-950',
  textSecondary: 'text-slate-700',
  textMuted: 'text-slate-600',

  // 30% secondary surfaces & borders
  surfaceCard: 'rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6',
  surfaceSubtle: 'rounded-lg border border-slate-200 bg-slate-50',
  surfaceMuted: 'rounded-lg border border-slate-300 bg-slate-100 text-slate-900',
  divider: 'border-slate-200',

  // 10% primary accent (ONLY for primary CTA, selected seats, focus ring)
  focusRing: 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700',
  primaryLinkButton:
    'inline-flex min-h-11 items-center justify-center rounded-md bg-blue-800 px-4 py-2 text-sm font-medium text-white hover:bg-blue-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700',
  ghostButton:
    'inline-flex min-h-11 items-center gap-2 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700',
  stickyMobileBar:
    'fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 p-4 shadow-lg backdrop-blur md:hidden',
  stickyDesktopSummary:
    'hidden md:sticky md:top-6 md:grid md:gap-4 md:rounded-xl md:border md:border-slate-200 md:bg-white md:p-6 md:shadow-sm',

  // Screen & row labels
  screenBar: 'h-2 w-full rounded-full bg-slate-800',
  stickyRowLabel:
    'sticky left-0 z-10 w-6 shrink-0 bg-slate-50 py-1 text-center text-xs font-semibold text-slate-700',

  // Seat states & types (no extra accent colors)
  seat: {
    standard: 'border border-slate-300 bg-white text-slate-950 hover:bg-slate-100',
    vip: 'border-2 border-slate-700 bg-white text-slate-950 hover:bg-slate-100',
    couple: 'border-2 border-slate-600 bg-white text-slate-950 hover:bg-slate-100',
    selected: 'border-2 border-blue-800 bg-blue-700 text-white shadow-sm hover:bg-blue-800',
    held: 'border border-dashed border-slate-400 bg-slate-100 text-slate-700 cursor-not-allowed',
    booked: 'border border-slate-300 bg-slate-200 text-slate-700 cursor-not-allowed',
  },

  // Feedback, warning & badges
  countdownNormal: 'border-slate-300 bg-slate-100 text-slate-900',
  countdownWarning: 'border-red-300 bg-red-50 text-red-900',
  alert: {
    error: 'border-red-300 bg-red-50 text-red-900',
    success: 'border-emerald-300 bg-emerald-50 text-emerald-900',
    warning: 'border-amber-300 bg-amber-50 text-amber-900',
    info: 'border-blue-300 bg-blue-50 text-blue-900',
  },
  badge: {
    neutral: 'bg-slate-100 text-slate-800 border-slate-300',
    success: 'bg-emerald-50 text-emerald-900 border-emerald-300',
    warning: 'bg-amber-50 text-amber-900 border-amber-300',
    danger: 'bg-red-50 text-red-900 border-red-300',
    info: 'bg-blue-50 text-blue-900 border-blue-300',
  },

  // Skeletons
  skeletonStrong: 'animate-pulse rounded bg-slate-200',
  skeletonSoft: 'animate-pulse rounded bg-slate-100',

  // Dialog
  dialogBackdrop: 'fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4',
  dialogPanel: 'w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl',
  dialogConfirmPrimary:
    'min-h-11 rounded-md bg-blue-800 px-4 py-2 text-sm font-medium text-white hover:bg-blue-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 disabled:opacity-50 cursor-pointer',
  dialogConfirmDanger:
    'min-h-11 rounded-md bg-red-700 px-4 py-2 text-sm font-medium text-white hover:bg-red-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700 disabled:opacity-50 cursor-pointer',
  dialogCancel:
    'min-h-11 rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-900 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 cursor-pointer',
  dangerOutlineButton: 'border-red-300 text-red-800 hover:bg-red-50',
};
