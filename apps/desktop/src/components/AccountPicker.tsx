/**
 * Keyboard-first account picker: type a number or part of a name, use the
 * arrow keys, press Enter or Tab to choose. Accounts are grouped by type.
 */
import type { Account, Chart } from '@ledgerlab/engine';
import { useId, useMemo, useRef, useState } from 'react';
import { TYPE_LABEL } from '../lib/format';
import { useSettings } from '../lib/settings';

interface Props {
  chart: Chart;
  value: string;
  onChange: (accountId: string) => void;
  autoFocus?: boolean;
  ariaLabel?: string;
  invalid?: boolean;
  /** Include inactive and header accounts (e.g. for viewing a ledger). */
  includeAll?: boolean;
}

export function AccountPicker({ chart, value, onChange, autoFocus, ariaLabel, invalid, includeAll }: Props) {
  const { settings } = useSettings();
  const listId = useId();
  const selected = chart.get(value);
  const label = (a: Account) => (settings.showAccountCodes ? `${a.code} ${a.name}` : a.name);
  const [text, setText] = useState<string | null>(null); // null = not editing
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const options = useMemo(() => {
    const q = (text ?? '').trim().toLowerCase();
    const pool = chart.accounts.filter((a) => includeAll || (a.isActive && !a.isHeader));
    if (!q) return pool;
    const words = q.split(/\s+/);
    return pool
      .filter((a) => {
        const hay = `${a.code} ${a.name}`.toLowerCase();
        return words.every((w) => hay.includes(w));
      })
      .sort((x, y) => Number(!x.code.startsWith(q)) - Number(!y.code.startsWith(q)));
  }, [chart, text, includeAll]);

  const choose = (a: Account | undefined) => {
    if (!a) return;
    onChange(a.id);
    setText(null);
    setOpen(false);
  };

  return (
    <div className="picker">
      <input
        ref={inputRef}
        className="input"
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-label={ariaLabel ?? 'Account'}
        aria-invalid={invalid || undefined}
        autoFocus={autoFocus}
        placeholder="Type account number or name…"
        value={text ?? (selected ? label(selected) : '')}
        onFocus={(e) => {
          e.currentTarget.select();
          setOpen(true);
          setActive(0);
        }}
        onChange={(e) => {
          setText(e.target.value);
          setOpen(true);
          setActive(0);
        }}
        onBlur={() => {
          // Leaving with an exact single match picks it; otherwise restore the label.
          if (text && options.length === 1) choose(options[0]);
          setText(null);
          setOpen(false);
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setOpen(true);
            setActive((i) => Math.min(i + 1, options.length - 1));
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActive((i) => Math.max(i - 1, 0));
          } else if ((e.key === 'Enter' || e.key === 'Tab') && open && text !== null && options.length > 0) {
            if (e.key === 'Enter') e.preventDefault();
            choose(options[active]);
          } else if (e.key === 'Escape') {
            setText(null);
            setOpen(false);
          }
        }}
      />
      {open && options.length > 0 && (
        <ul className="picker-list" id={listId} role="listbox">
          {options.map((a, i) => (
              <li
                key={a.id}
                role="option"
                aria-selected={i === active}
                onMouseDown={(e) => {
                  e.preventDefault();
                  choose(a);
                }}
                onMouseEnter={() => setActive(i)}
              >
                <span className="code">{a.code}</span>
                <span>{a.name}</span>
                <span className="type">{a.isContra ? 'contra ' : ''}{TYPE_LABEL[a.type].toLowerCase()}</span>
              </li>
          ))}
        </ul>
      )}
    </div>
  );
}
