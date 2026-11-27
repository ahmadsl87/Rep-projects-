import type { StatementSection } from '@ledgerlab/engine';
import type { ReactNode } from 'react';
import { useMoney } from '../../lib/format';

export function StatementFrame({ company, title, period, children }: { company: string; title: string; period: string; children: ReactNode }) {
  return (
    <div className="card statement" aria-label={title}>
      <div className="statement-head">
        <div className="co">{company}</div>
        <div className="title">{title}</div>
        <div className="period">{period}</div>
      </div>
      {children}
    </div>
  );
}

/** Two-column statement layout: account lines in the inner column, section totals in the outer column. */
export function Row({ label, inner, outer, kind = 'line', indent = 0, testId }: { label: ReactNode; inner?: number; outer?: number; kind?: 'line' | 'section' | 'subtotal' | 'total' | 'grand'; indent?: 0 | 1 | 2; testId?: string }) {
  const { fmt } = useMoney();
  return (
    <div className={`stmt-row ${kind}`} data-testid={testId}>
      <span className={indent ? `i${indent}` : undefined}>{label}</span>
      <span className="amt col1">{inner !== undefined ? fmt(inner) : ''}</span>
      <span className="amt col2">{outer !== undefined ? fmt(outer) : ''}</span>
    </div>
  );
}

export function SectionRows({ section, totalLabel, testId }: { section: StatementSection; totalLabel?: string; testId?: string }) {
  if (section.lines.length === 0) return null;
  return (
    <>
      <Row label={section.label} kind="section" />
      {section.lines.map((l, i) =>
        l.kind === 'net' ? (
          <Row key={i} label={<em>{l.label}</em>} indent={1} inner={l.amount} />
        ) : (
          <Row key={i} label={l.label} indent={(l.indent >= 2 ? 2 : 1) as 1 | 2} inner={l.amount} />
        ),
      )}
      <Row label={totalLabel ?? `Total ${section.label.toLowerCase()}`} kind="subtotal" outer={section.total} testId={testId} />
    </>
  );
}
