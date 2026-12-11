import { cn } from '@/lib/utils';

const BADGE_VARIANTS = {
  default: 'bg-primary text-primary-foreground',
  secondary: 'bg-muted text-foreground',
  outline: 'border border-foreground text-foreground bg-card',
  destructive: 'bg-[#FA6E66] text-white',
  success: 'bg-[#61E883] text-black',
  warning: 'bg-[#FADC65] text-black',
  ratingP: 'bg-[#61E883] text-black font-bold',
  ratingT13: 'bg-[#FADC65] text-black font-bold',
  ratingT16: 'bg-[#FAAB67] text-black font-bold',
  ratingT18: 'bg-[#FA6E66] text-white font-bold',
};

export function Badge({ className, variant = 'default', ...props }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-none px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wide',
        BADGE_VARIANTS[variant] || BADGE_VARIANTS.default,
        className
      )}
      {...props}
    />
  );
}
