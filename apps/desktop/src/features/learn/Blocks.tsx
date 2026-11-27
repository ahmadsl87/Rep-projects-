/** Renders lesson content blocks. */
import type { Block, VisualizerStep } from '@ledgerlab/content';
import { Fragment, useState, type ReactNode } from 'react';
import { Icon } from '../../components/Icon';
import { useMoney } from '../../lib/format';

/** Inline text with **bold** support (the only markup lessons use). */
export function Rich({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return (
    <>
      {parts.map((p, i) => (p.startsWith('**') && p.endsWith('**') ? <strong key={i}>{p.slice(2, -2)}</strong> : <Fragment key={i}>{p}</Fragment>))}
    </>
  );
}

export function Blocks({ blocks }: { blocks: readonly Block[] }) {
  return (
    <div className="prose">
      {blocks.map((b, i) => (
        <BlockView key={i} block={b} />
      ))}
    </div>
  );
}

function BlockView({ block: b }: { block: Block }): ReactNode {
  const { fmt } = useMoney();
  switch (b.t) {
    case 'h':
      return <h3>{b.text}</h3>;
    case 'p':
      return (
        <p>
          <Rich text={b.text} />
        </p>
      );
    case 'list': {
      const items = b.items.map((it, i) => (
        <li key={i}>
          <Rich text={it} />
        </li>
      ));
      return b.ordered ? <ol>{items}</ol> : <ul>{items}</ul>;
    }
    case 'callout':
      return (
        <div className={`callout ${b.tone}`}>
          <Icon name={b.tone === 'warn' ? 'alert' : b.tone === 'tip' ? 'sparkle' : 'info'} size={18} />
          <div>
            {b.title && <strong className="callout-title">{b.title}</strong>}
            <p>
              <Rich text={b.text} />
            </p>
          </div>
        </div>
      );
    case 'table':
      return (
        <div className="table-wrap card">
          <table className="grid">
            {b.caption && <caption>{b.caption}</caption>}
            <thead>
              <tr>{b.head.map((h, i) => <th key={i} className={b.numeric?.includes(i) ? 'num' : undefined}>{h}</th>)}</tr>
            </thead>
            <tbody>
              {b.rows.map((r, i) => (
                <tr key={i}>
                  {r.map((c, j) => (
                    <td key={j} className={b.numeric?.includes(j) ? 'num' : undefined}>
                      <Rich text={c} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case 'entry':
      return (
        <div className="card table-wrap lesson-entry">
          <table className="grid fixed">
            <thead>
              <tr>
                <th>{b.caption ?? b.date ?? 'Journal entry'}{b.caption && b.date ? ` · ${b.date}` : ''}</th>
                <th className="num">Debit</th>
                <th className="num">Credit</th>
              </tr>
            </thead>
            <tbody>
              {b.lines.map((l, i) => (
                <tr key={i}>
                  <td className={l.credit ? 'indent' : undefined}>{l.account}</td>
                  <td className="num">{l.debit ? fmt(l.debit) : ''}</td>
                  <td className="num">{l.credit ? fmt(l.credit) : ''}</td>
                </tr>
              ))}
              {b.memo && (
                <tr className="sub">
                  <td colSpan={3}><em className="muted">{b.memo}</em></td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      );
    case 'equation': {
      const sign = (n: number) => (n === 0 ? '—' : n > 0 ? `+${fmt(n)}` : `−${fmt(-n).replace(/[()]/g, '')}`);
      const tot = b.rows.reduce((s, r) => ({ a: s.a + r.assets, l: s.l + r.liabilities, e: s.e + r.equity }), { a: 0, l: 0, e: 0 });
      return (
        <div className="card table-wrap">
          <table className="grid fixed">
            <thead><tr><th /><th className="num">Assets</th><th className="num">= Liabilities</th><th className="num">+ Equity</th></tr></thead>
            <tbody>
              {b.rows.map((r, i) => (
                <tr key={i}><td>{r.label}</td><td className="num">{sign(r.assets)}</td><td className="num">{sign(r.liabilities)}</td><td className="num">{sign(r.equity)}</td></tr>
              ))}
            </tbody>
            {b.showTotals && (
              <tfoot><tr><td>Totals</td><td className="num">{fmt(tot.a)}</td><td className="num">{fmt(tot.l)}</td><td className="num">{fmt(tot.e)}</td></tr></tfoot>
            )}
          </table>
        </div>
      );
    }
    case 'taccounts':
      return (
        <div className="taccount-grid">
          {b.accounts.map((a) => {
            const d = a.debits.reduce((s, x) => s + x, 0);
            const c = a.credits.reduce((s, x) => s + x, 0);
            return (
              <div className="taccount" key={a.name}>
                <div className="t-title">{a.name}</div>
                <div className="t-body">
                  <div className="t-side">
                    {a.debits.map((x, i) => <div className="t-row" key={i}><span /><span className="num">{fmt(x)}</span></div>)}
                    <div className="t-fill" />
                    <div className="t-row t-balance" style={{ visibility: d > c ? 'visible' : 'hidden' }}><span>Bal.</span><span className="num">{fmt(d - c)}</span></div>
                  </div>
                  <div className="t-side">
                    {a.credits.map((x, i) => <div className="t-row" key={i}><span /><span className="num">{fmt(x)}</span></div>)}
                    <div className="t-fill" />
                    <div className="t-row t-balance" style={{ visibility: c > d ? 'visible' : 'hidden' }}><span>Bal.</span><span className="num">{fmt(c - d)}</span></div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      );
    case 'steps':
      return <Steps steps={b.steps} />;
    case 'visualizer':
      return <Visualizer company={b.company} steps={b.steps} />;
  }
}

function Steps({ steps }: { steps: { title: string; body: Block[] }[] }) {
  const [shown, setShown] = useState(1);
  return (
    <div className="steps">
      {steps.slice(0, shown).map((s, i) => (
        <section key={i} className="step card">
          <div className="step-head"><span className="step-no">{i + 1}</span><strong>{s.title}</strong></div>
          <Blocks blocks={s.body} />
        </section>
      ))}
      <div className="row">
        {shown < steps.length ? (
          <button className="btn btn-primary" onClick={() => setShown((n) => n + 1)}>Show step {shown + 1} of {steps.length}</button>
        ) : (
          <span className="muted small">All {steps.length} steps shown.</span>
        )}
        {shown < steps.length && <button className="btn btn-ghost" onClick={() => setShown(steps.length)}>Show all</button>}
      </div>
    </div>
  );
}

/** Interactive accounting-equation visualizer: apply transactions one at a time. */
export function Visualizer({ company, steps }: { company: string; steps: VisualizerStep[] }) {
  const { fmt } = useMoney();
  const [applied, setApplied] = useState(0);
  const done = steps.slice(0, applied);
  const totals = done.reduce((s, x) => ({ a: s.a + x.assets, l: s.l + x.liabilities, e: s.e + x.equity }), { a: 0, l: 0, e: 0 });
  // Scale bars to the highest total assets reached at any step.
  let running = 0;
  const max = Math.max(1, ...steps.map((s) => (running += s.assets)));
  const last = done.at(-1);
  const pct = (n: number) => `${Math.max(0, (n / max) * 100)}%`;
  return (
    <div className="card visualizer" aria-label="Accounting equation visualizer">
      <div className="card-head">
        <h3>{company}: the equation in action</h3>
        <span className="spacer" />
        <span className={`badge ${totals.a === totals.l + totals.e ? 'ok' : 'void'}`}>{totals.a === totals.l + totals.e ? '✓ In balance' : '✗ Out of balance'}</span>
      </div>
      <div className="card-body vis-body">
        <div className="vis-bars">
          <div className="vis-col">
            <div className="vis-label">Assets</div>
            <div className="vis-track"><div className="vis-bar assets" style={{ height: pct(totals.a) }} /></div>
            <div className="vis-value" data-testid="vis-assets">{fmt(totals.a, { symbol: true })}</div>
          </div>
          <div className="eq-op">=</div>
          <div className="vis-col">
            <div className="vis-label">Liabilities + Equity</div>
            <div className="vis-track stacked">
              <div className="vis-bar equity" style={{ height: pct(totals.e) }} title="Equity" />
              <div className="vis-bar liabilities" style={{ height: pct(totals.l) }} title="Liabilities" />
            </div>
            <div className="vis-value">{fmt(totals.l, { symbol: true })} + {fmt(totals.e, { symbol: true })}</div>
          </div>
        </div>
        <ol className="vis-steps">
          {steps.map((s, i) => (
            <li key={i} className={i < applied ? 'applied' : i === applied ? 'next' : undefined}>
              {s.text}
              {i < applied && (
                <span className="vis-effect">
                  A {s.assets >= 0 ? '+' : '−'}{fmt(Math.abs(s.assets))} · L {s.liabilities >= 0 ? '+' : '−'}{fmt(Math.abs(s.liabilities))} · E {s.equity >= 0 ? '+' : '−'}{fmt(Math.abs(s.equity))}
                </span>
              )}
            </li>
          ))}
        </ol>
      </div>
      <div className="dialog-foot" style={{ justifyContent: 'space-between' }}>
        <span className="small">{last ? <><strong>Why: </strong>{last.explain}</> : 'Press “Apply next transaction” to start.'}</span>
        <div className="row">
          <button className="btn" onClick={() => setApplied(0)} disabled={applied === 0}>Reset</button>
          <button className="btn btn-primary" onClick={() => setApplied((n) => Math.min(n + 1, steps.length))} disabled={applied === steps.length}>
            Apply next transaction
          </button>
        </div>
      </div>
    </div>
  );
}
