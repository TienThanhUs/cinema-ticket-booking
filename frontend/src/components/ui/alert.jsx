import { cn } from '@/lib/utils';

const ALERT_VARIANTS = {
  default: 'bg-muted text-foreground border-border',
  destructive: 'bg-red-50 text-red-900 border-red-300',
  success: 'bg-emerald-50 text-emerald-950 border-emerald-300',
};

export function Alert({ className, variant = 'default', role = 'alert', ...props }) {
  return (
    <div
      role={role}
      className={cn(
        'w-full rounded-none border p-4 text-sm',
        ALERT_VARIANTS[variant] || ALERT_VARIANTS.default,
        className
      )}
      {...props}
    />
  );
}

export function AlertTitle({ className, ...props }) {
  return <h3 className={cn('mb-1 font-bold uppercase tracking-tight', className)} {...props} />;
}

export function AlertDescription({ className, ...props }) {
  return <div className={cn('text-sm leading-relaxed', className)} {...props} />;
}
