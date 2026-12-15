import { useRef, useState } from 'react';

type Props = {
  length?: number;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  invalid?: boolean;
};

/** One hidden input under N boxes, so paste and SMS autofill ("one-time-code") just work. */
export function CodeInput({ length = 6, value, onChange, disabled, invalid }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [focused, setFocused] = useState(true);

  return (
    <div className="relative" onClick={() => inputRef.current?.focus()}>
      <input
        ref={inputRef}
        type="text"
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9]*"
        maxLength={length}
        autoFocus
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, length))}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        aria-label={`${length}-digit code`}
        aria-invalid={invalid || undefined}
        className="absolute inset-0 h-full w-full cursor-text text-base opacity-0"
      />
      <div className="flex justify-between gap-2 sm:gap-3" aria-hidden="true">
        {Array.from({ length }).map((_, index) => {
          const digit = value[index] ?? '';
          const current = focused && (value.length === index || (value.length === length && index === length - 1));
          return (
            <div
              key={index}
              className={`flex aspect-square max-w-[3.25rem] flex-1 items-center justify-center rounded-xl border bg-raised text-xl font-semibold text-ink transition-colors ${
                invalid ? 'border-bad/60' : current ? 'border-accent ring-2 ring-accent/40' : digit ? 'border-ink2/40' : 'border-line'
              }`}
            >
              {digit || (current ? <span className="h-6 w-px animate-pulse bg-accent" /> : null)}
            </div>
          );
        })}
      </div>
    </div>
  );
}
