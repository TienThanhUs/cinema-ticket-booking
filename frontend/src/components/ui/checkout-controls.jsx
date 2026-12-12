import { cn } from '../../lib/utils.js';

export function Button({ className, variant = 'primary', type = 'button', ...props }) {
  return (
    <button
      type={type}
      className={cn(
        'inline-flex min-h-11 items-center justify-center rounded-md px-4 py-2 font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 disabled:opacity-50 cursor-pointer disabled:cursor-default',
        variant === 'primary'
          ? 'bg-blue-800 text-white hover:bg-blue-900'
          : 'border border-slate-400 bg-white text-slate-900 hover:bg-slate-100',
        className
      )}
      {...props}
    />
  );
}

export function Card({ className, ...props }) {
  return (
    <section
      className={cn('rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6', className)}
      {...props}
    />
  );
}

export function Field({ label, id, error, inputProps, type = 'text' }) {
  return (
    <div className="grid gap-1">
      <label htmlFor={id} className="font-medium">
        {label}
      </label>
      <input
        type={type}
        id={id}
        aria-invalid={!!error}
        aria-describedby={error ? id + '-error' : undefined}
        className="min-h-11 rounded-md border border-slate-400 px-3 focus-visible:outline-2 focus-visible:outline-blue-700"
        {...inputProps}
      />
      {error && (
        <p id={id + '-error'} role="alert" className="text-sm text-red-800">
          {error}
        </p>
      )}
    </div>
  );
}

export function Page({ title, children }) {
  return (
    <main className="min-h-screen bg-slate-50 px-4 py-6 text-slate-950 sm:py-10">
      <div className="mx-auto grid max-w-6xl gap-6">
        <h1 className="text-2xl font-bold sm:text-3xl">{title}</h1>
        {children}
      </div>
    </main>
  );
}
