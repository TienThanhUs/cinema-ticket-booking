import { Button as UiButton } from '@/components/ui/button';
import { Input as UiInput } from '@/components/ui/input';
import { Label as UiLabel } from '@/components/ui/label';
import { cn } from '@/lib/utils';

export function Button({ className, variant = 'primary', type = 'button', ...props }) {
  const mappedVariant = variant === 'secondary' ? 'outline' : variant === 'primary' ? 'default' : variant;
  return <UiButton type={type} variant={mappedVariant} className={className} {...props} />;
}

export function Card({ className, ...props }) {
  return (
    <section
      className={cn(
        'rounded-none border border-border bg-card p-4 text-card-foreground sm:p-6',
        className
      )}
      {...props}
    />
  );
}

export function Field({ label, id, error, inputProps, type = 'text' }) {
  return (
    <div className="grid gap-1.5">
      <UiLabel htmlFor={id}>{label}</UiLabel>
      <UiInput
        type={type}
        id={id}
        aria-invalid={!!error}
        aria-describedby={error ? id + '-error' : undefined}
        {...inputProps}
      />
      {error && (
        <p id={id + '-error'} role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

export function Page({ title, children }) {
  return (
    <section className="mx-auto grid w-full max-w-6xl gap-6">
      <h1 className="border-b-[3px] border-foreground pb-3 text-2xl font-black tracking-tight text-foreground uppercase sm:text-3xl">
        {title}
      </h1>
      {children}
    </section>
  );
}
