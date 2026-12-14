// Centralized class map using the team's design system tokens (index.css + @/components/ui).

export const SEAT_BOOKING_THEME = {
  textPrimary: 'text-foreground',
  textSecondary: 'text-foreground/85',
  textMuted: 'text-muted-foreground',

  surfaceSubtle: 'rounded-none border border-border bg-muted/50',
  surfaceGrid: 'rounded-none border border-border bg-background',
  divider: 'border-border',

  focusRing:
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
  screenBar: 'h-2 w-full bg-foreground',
  stickyRowLabel:
    'sticky left-0 z-10 w-6 shrink-0 bg-background py-1 text-center text-xs font-bold text-foreground',

  stickyMobileBar:
    'fixed inset-x-0 bottom-14 z-30 border-t border-border bg-background/95 p-4 backdrop-blur md:hidden',
  stickyDesktopSummary:
    'hidden md:sticky md:top-24 md:grid md:gap-4 md:rounded-none md:border md:border-border md:bg-card md:p-6',

  seat: {
    standard: 'border border-input bg-background text-foreground hover:bg-muted',
    vip: 'border-2 border-foreground bg-background text-foreground hover:bg-muted',
    couple: 'border-2 border-foreground/70 bg-background text-foreground hover:bg-muted',
    selected: 'border-2 border-primary bg-primary text-primary-foreground hover:bg-neutral-800',
    held: 'border border-dashed border-foreground/40 bg-muted text-muted-foreground cursor-not-allowed',
    booked: 'border border-border bg-muted text-muted-foreground cursor-not-allowed',
  },

  countdownNormal: 'border-border bg-muted text-foreground',
  countdownWarning: 'border-destructive bg-red-50 text-red-900',
  dangerOutlineButton: 'border-destructive text-destructive hover:bg-destructive hover:text-white',
};
