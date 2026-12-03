import { useId, type InputHTMLAttributes } from 'react';

interface MoneyInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label: string;
  error?: string;
  hint?: string;
}

export function MoneyInput({ label, error, hint, className = '', ...rest }: MoneyInputProps) {
  const id = useId();
  const describedBy = error ? `${id}-err` : hint ? `${id}-hint` : undefined;

  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block text-sm font-medium">
        {label}
      </label>
      <div
        className={`flex h-10 w-full items-center overflow-hidden rounded-md border bg-surface transition-colors focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-primary ${
          error ? 'border-danger' : 'border-border'
        }`}
      >
        <span className="flex h-full items-center border-r border-border bg-surface-2 px-3 text-sm font-medium text-muted select-none">
          KES
        </span>
        <input
          id={id}
          type="text"
          inputMode="decimal"
          aria-invalid={!!error}
          aria-describedby={describedBy}
          {...rest}
          className={`money h-full w-full bg-transparent px-3 text-base text-text placeholder:text-muted focus:outline-none disabled:cursor-not-allowed disabled:bg-surface-2 disabled:opacity-60 ${className}`}
        />
      </div>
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
