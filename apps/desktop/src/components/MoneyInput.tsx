import { useState } from 'react';
import { useMoney } from '../lib/format';

/**
 * Amount entry. Accepts "1,250.50", "1250.5" or "$1,250"; shows the
 * formatted value when not focused. Calls onChange with minor units, or
 * null when the text is not a valid amount.
 */
export function MoneyInput({
  value,
  onChange,
  ariaLabel,
  onKeyDown,
  allowNegative = false,
  placeholder,
}: {
  value: number;
  onChange: (minor: number, valid: boolean) => void;
  ariaLabel: string;
  onKeyDown?: React.KeyboardEventHandler<HTMLInputElement>;
  /** Accept decreases such as -500 (equation and numeric exercises). */
  allowNegative?: boolean;
  placeholder?: string;
}) {
  const { fmt, parse } = useMoney();
  const [text, setText] = useState<string | null>(null);
  const [invalid, setInvalid] = useState(false);
  const shown = text ?? (value === 0 ? '' : fmt(value));

  return (
    <input
      className="input num"
      inputMode="decimal"
      aria-label={ariaLabel}
      aria-invalid={invalid || undefined}
      value={shown}
      placeholder={placeholder}
      onFocus={(e) => {
        // Switch to the raw number and select it synchronously. (Selecting on a later
        // frame would swallow digits typed immediately after focusing.)
        const raw = value === 0 ? '' : (value < 0 ? '-' : '') + fmt(Math.abs(value)).replace(/[(),]/g, '');
        e.currentTarget.value = raw;
        e.currentTarget.select();
        setText(raw);
      }}
      onChange={(e) => {
        const t = e.target.value;
        setText(t);
        if (t.trim() === '') {
          setInvalid(false);
          onChange(0, true);
          return;
        }
        try {
          const m = parse(t);
          const ok = allowNegative || m >= 0;
          setInvalid(!ok);
          onChange(m, ok);
        } catch {
          setInvalid(true);
          onChange(0, false);
        }
      }}
      onBlur={() => setText(null)}
      onKeyDown={onKeyDown}
    />
  );
}
