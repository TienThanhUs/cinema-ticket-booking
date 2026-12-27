import { forwardRef } from 'react';
import { cn } from '@/lib/utils';

const VARIANT_CLASSES = {
  default: 'bg-primary text-primary-foreground hover:bg-neutral-800',
  invert: 'bg-white text-black hover:bg-neutral-200 font-bold',
  secondary: 'bg-muted text-foreground hover:bg-neutral-200',
  outline:
    'border border-foreground bg-transparent text-foreground hover:bg-foreground hover:text-white',
  outlineLight: 'border border-white/40 bg-transparent text-white hover:bg-white hover:text-black',
  ghost: 'text-foreground hover:bg-muted',
  destructive: 'bg-destructive text-destructive-foreground hover:bg-red-700',
  link: 'text-foreground underline-offset-4 hover:underline',
};

const SIZE_CLASSES = {
  default: 'min-h-11 px-5 py-2 text-sm',
  sm: 'min-h-9 px-3.5 py-1.5 text-sm',
  lg: 'min-h-12 px-8 py-3 text-sm uppercase tracking-wider font-bold',
  icon: 'h-11 w-11 p-0',
};

export function buttonClasses({ variant = 'default', size = 'default', className } = {}) {
  return cn(
    'inline-flex items-center justify-center gap-2 rounded-none font-medium transition-colors cursor-pointer disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
    VARIANT_CLASSES[variant] || VARIANT_CLASSES.default,
    SIZE_CLASSES[size] || SIZE_CLASSES.default,
    className
  );
}

export const Button = forwardRef(function Button(
  { className, variant = 'default', size = 'default', type = 'button', ...props },
  ref
) {
  return (
    <button
      ref={ref}
      type={type}
      className={buttonClasses({ variant, size, className })}
      {...props}
    />
  );
});
