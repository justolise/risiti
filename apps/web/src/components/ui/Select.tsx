import { useId, type SelectHTMLAttributes } from 'react';

interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label: string;
  error?: string;
  hint?: string;
}

export function Select({ label, error, hint, className = '', children, ...rest }: SelectProps) {
  const id = useId();
  const describedBy = error ? `${id}-err` : hint ? `${id}-hint` : undefined;

  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block text-sm font-medium">
        {label}
      </label>
      <select
        id={id}
        aria-invalid={!!error}
        aria-describedby={describedBy}
        {...rest}
        className={`h-10 w-full rounded-md border border-border bg-surface px-3 text-base text-text transition-colors aria-invalid:border-danger disabled:cursor-not-allowed disabled:bg-surface-2 disabled:opacity-60 ${className}`}
      >
        {children}
      </select>
      {error ? (
        <p id={`${id}-err`} className="text-sm text-danger">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-sm text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
