import { useEffect, useRef } from 'react';

export const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
/** Label for the primary modifier key on this OS. */
export const MOD = isMac ? '⌘' : 'Ctrl';
export const ALT = isMac ? '⌥' : 'Alt';

export interface Hotkey {
  /** KeyboardEvent.code, e.g. "Enter", "KeyS", "Digit1". Using codes keeps shortcuts layout-independent (also for Arabic keyboards). */
  code: string;
  mod?: boolean;
  alt?: boolean;
  shift?: boolean;
  /** Fire even when focus is in a text field. */
  inInputs?: boolean;
}

function matches(e: KeyboardEvent, k: Hotkey): boolean {
  const mod = isMac ? e.metaKey : e.ctrlKey;
  return e.code === k.code && mod === !!k.mod && e.altKey === !!k.alt && e.shiftKey === !!k.shift;
}

const isTyping = (t: EventTarget | null) =>
  t instanceof HTMLElement && (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName));

/** Register a keyboard shortcut while the component is mounted. */
export function useHotkey(key: Hotkey | Hotkey[], handler: (e: KeyboardEvent) => void, enabled = true) {
  const ref = useRef(handler);
  ref.current = handler;
  const keys = Array.isArray(key) ? key : [key];
  const sig = JSON.stringify(keys);
  useEffect(() => {
    if (!enabled) return;
    const list = JSON.parse(sig) as Hotkey[];
    const onKey = (e: KeyboardEvent) => {
      for (const k of list) {
        if (!matches(e, k)) continue;
        if (!k.inInputs && isTyping(e.target)) continue;
        e.preventDefault();
        ref.current(e);
        return;
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [sig, enabled]);
}

export function hotkeyLabel(k: Hotkey): string {
  const parts: string[] = [];
  if (k.mod) parts.push(MOD);
  if (k.alt) parts.push(ALT);
  if (k.shift) parts.push('Shift');
  parts.push(k.code.replace(/^Key|^Digit/, '').replace('Slash', '?').replace('Enter', '↵'));
  return parts.join(isMac ? '' : '+');
}
