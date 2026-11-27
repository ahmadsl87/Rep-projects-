import type { Issue } from '@ledgerlab/engine';
import { Icon } from './Icon';

/** Errors and teaching warnings, in plain language. */
export function Issues({ errors = [], warnings = [], okText }: { errors?: Issue[]; warnings?: Issue[]; okText?: string }) {
  if (errors.length === 0 && warnings.length === 0) {
    return okText ? (
      <ul className="issues" aria-live="polite">
        <li className="issue ok">
          <Icon name="check" size={16} />
          <span>{okText}</span>
        </li>
      </ul>
    ) : null;
  }
  return (
    <ul className="issues" aria-live="polite">
      {errors.map((i, n) => (
        <li key={`e${n}`} className="issue error">
          <Icon name="alert" size={16} />
          <span className="issue-text">
            <strong>Can’t post: </strong>
            {i.message}
          </span>
        </li>
      ))}
      {warnings.map((i, n) => (
        <li key={`w${n}`} className="issue warning">
          <Icon name="info" size={16} />
          <span className="issue-text">
            <strong>Check: </strong>
            {i.message}
          </span>
        </li>
      ))}
    </ul>
  );
}
