import { useEffect, useRef, type ReactNode } from 'react';
import { Icon } from './Icon';

/** Modal dialog on the native <dialog> element (focus trap and Esc to close come built in). */
export function Dialog({
  open,
  title,
  onClose,
  children,
  footer,
  wide,
}: {
  open: boolean;
  title: ReactNode;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog ref={ref} className={`dialog${wide ? ' wide' : ''}`} onClose={onClose} onCancel={onClose} aria-label={typeof title === 'string' ? title : undefined}>
      {open && (
        <>
          <div className="dialog-head">
            <h2>{title}</h2>
            <span className="spacer" />
            <button className="btn btn-ghost btn-icon" onClick={onClose} aria-label="Close">
              <Icon name="x" />
            </button>
          </div>
          <div className="dialog-body">{children}</div>
          {footer && <div className="dialog-foot">{footer}</div>}
        </>
      )}
    </dialog>
  );
}
