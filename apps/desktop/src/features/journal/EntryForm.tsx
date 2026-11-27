/**
 * General journal entry form with live validation, the accounting-equation
 * effect of the entry, and keyboard shortcuts for fast entry.
 */
import { ENTRY_TYPES, validateEntry, type Chart, type DraftEntry, type EntryType, type Issue, type Period } from '@ledgerlab/engine';
import { useEffect, useMemo, useState } from 'react';
import { AccountPicker } from '../../components/AccountPicker';
import { Icon } from '../../components/Icon';
import { Issues } from '../../components/Issues';
import { MoneyInput } from '../../components/MoneyInput';
import { useToast } from '../../components/Toast';
import { ENTRY_TYPE_LABEL, useMoney } from '../../lib/format';
import { ALT, MOD, useHotkey } from '../../lib/shortcuts';
import { useCompanyMutation } from '../../session/queries';
import { useOpenSession } from '../../session/SessionContext';

interface LineState {
  key: number;
  accountId: string;
  debit: number;
  credit: number;
  memo: string;
  badAmount: boolean;
}

let keySeq = 1;
const blankLine = (): LineState => ({ key: keySeq++, accountId: '', debit: 0, credit: 0, memo: '', badAmount: false });

export interface DraftToEdit {
  id: string;
  draft: DraftEntry;
}

function defaultDate(periods: Period[]): string {
  const open = periods.filter((p) => p.status === 'open');
  const today = new Date().toISOString().slice(0, 10);
  if (open.some((p) => today >= p.startDate && today <= p.endDate)) return today;
  return open[0]?.startDate ?? today;
}

export function EntryForm({ chart, periods, editing, onDone }: { chart: Chart; periods: Period[]; editing: DraftToEdit | null; onDone: () => void }) {
  const session = useOpenSession();
  const toast = useToast();
  const { fmt } = useMoney();
  const [date, setDate] = useState(() => defaultDate(periods));
  const [entryType, setEntryType] = useState<EntryType>('standard');
  const [memo, setMemo] = useState('');
  const [lines, setLines] = useState<LineState[]>(() => [blankLine(), blankLine()]);
  const [focusKey, setFocusKey] = useState<number | null>(null);
  const [result, setResult] = useState<{ entryNo: number; warnings: Issue[] } | null>(null);
  const [draftId, setDraftId] = useState<string | null>(null);

  // Load a draft for editing.
  useEffect(() => {
    if (!editing) return;
    const d = editing.draft;
    setDraftId(editing.id);
    setDate(d.date);
    setEntryType(d.entryType);
    setMemo(d.memo ?? '');
    const loaded = d.lines.map((l) => ({ ...blankLine(), accountId: l.accountId, debit: l.debit, credit: l.credit, memo: l.memo ?? '' }));
    while (loaded.length < 2) loaded.push(blankLine());
    setLines(loaded);
    setResult(null);
  }, [editing]);

  const usedLines = lines.filter((l) => l.accountId || l.debit || l.credit || l.memo);
  const draft: DraftEntry = {
    date,
    entryType,
    ...(memo.trim() && { memo: memo.trim() }),
    lines: usedLines.map((l) => ({ accountId: l.accountId, debit: l.debit, credit: l.credit, ...(l.memo.trim() && { memo: l.memo.trim() }) })),
  };
  const validation = useMemo(() => validateEntry(draft, { chart, periods, formatAmount: (m) => fmt(m, { symbol: true }) }), [JSON.stringify(draft), chart, periods, fmt]);
  const anyBadAmount = lines.some((l) => l.badAmount);
  const touched = usedLines.some((l) => l.debit || l.credit);
  const canPost = validation.ok && !anyBadAmount;

  // Effect on A = L + E (revenues and expenses change equity).
  const effect = useMemo(() => {
    let assets = 0;
    let liabilities = 0;
    let equity = 0;
    for (const l of draft.lines) {
      const a = chart.get(l.accountId);
      if (!a) continue;
      const net = l.debit - l.credit;
      if (a.type === 'asset') assets += net;
      else if (a.type === 'liability') liabilities -= net;
      else equity -= net;
    }
    return { assets, liabilities, equity };
  }, [JSON.stringify(draft.lines), chart]);

  const reset = () => {
    setLines([blankLine(), blankLine()]);
    setMemo('');
    setEntryType('standard');
    setDraftId(null);
  };

  const post = useCompanyMutation(async () => (draftId ? (await session.file.saveDraft(draft, draftId), session.file.postDraft(draftId)) : session.file.post(draft)));
  const save = useCompanyMutation(() => session.file.saveDraft(draft, draftId ?? undefined));

  const doPost = async () => {
    if (!canPost || post.isPending) return;
    const r = await post.mutateAsync(undefined);
    if (r.ok) {
      setResult({ entryNo: r.entry.entryNo, warnings: r.warnings });
      toast(`Entry #${r.entry.entryNo} posted`);
      reset();
      if (draftId) onDone();
    } else {
      toast(r.errors[0]?.message ?? 'The entry was not posted.', 'error');
    }
  };
  const doSave = async () => {
    if (usedLines.length === 0 || save.isPending) return;
    try {
      await save.mutateAsync(undefined);
      toast('Draft saved. It does not affect any balance until it is posted.');
      reset();
      onDone();
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e), 'error');
    }
  };

  useHotkey({ code: 'Enter', mod: true, inInputs: true }, () => void doPost());
  useHotkey({ code: 'KeyS', mod: true, inInputs: true }, () => void doSave());
  useHotkey({ code: 'KeyL', alt: true, inInputs: true }, () => addLine());

  const update = (key: number, patch: Partial<LineState>) => {
    setResult(null);
    setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  };
  const addLine = () => {
    const l = blankLine();
    setLines((ls) => [...ls, l]);
    setFocusKey(l.key);
  };
  const removeLine = (key: number) => setLines((ls) => (ls.length > 2 ? ls.filter((l) => l.key !== key) : ls.map((l) => (l.key === key ? { ...blankLine(), key } : l))));

  const diff = validation.totalDebit - validation.totalCredit;
  const sign = (n: number) => (n > 0 ? `+${fmt(n)}` : n < 0 ? `−${fmt(-n).replace(/[()]/g, '')}` : '0');

  return (
    <div className="card">
      <div className="card-head">
        <h2>{draftId ? 'Edit draft entry' : 'New journal entry'}</h2>
        <span className="spacer" />
        <span className="muted small">
          <kbd className="key">{MOD}+↵</kbd> post · <kbd className="key">{MOD}+S</kbd> draft · <kbd className="key">{ALT}+L</kbd> add line
        </span>
      </div>
      <div className="card-body stack">
        <div className="je-head">
          <label className="field">
            <span>Date</span>
            <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
          <label className="field">
            <span>Entry type</span>
            <select className="input" value={entryType} onChange={(e) => setEntryType(e.target.value as EntryType)}>
              {ENTRY_TYPES.filter((t) => t !== 'closing' && t !== 'reversing').map((t) => (
                <option key={t} value={t}>{ENTRY_TYPE_LABEL[t]}</option>
              ))}
            </select>
          </label>
          <label className="field memo">
            <span>Explanation</span>
            <input className="input" value={memo} onChange={(e) => setMemo(e.target.value)} placeholder="What happened? e.g. Paid March rent" />
          </label>
        </div>

        {/* No scroll container here: it would clip the account picker's dropdown. */}
        <div>
          <table className="grid je-lines">
            <thead>
              <tr>
                <th>Account</th>
                <th>Line memo</th>
                <th className="num">Debit</th>
                <th className="num">Credit</th>
                <th><span className="sr-only">Remove</span></th>
              </tr>
            </thead>
            <tbody>
              {lines.map((l, i) => (
                <tr key={l.key}>
                  <td>
                    <AccountPicker chart={chart} value={l.accountId} onChange={(id) => update(l.key, { accountId: id })} autoFocus={focusKey === l.key} ariaLabel={`Line ${i + 1} account`} />
                  </td>
                  <td>
                    <input className="input" value={l.memo} onChange={(e) => update(l.key, { memo: e.target.value })} aria-label={`Line ${i + 1} memo`} />
                  </td>
                  <td className="amount">
                    <MoneyInput value={l.debit} ariaLabel={`Line ${i + 1} debit`} onChange={(m, ok) => update(l.key, { debit: m, badAmount: !ok, ...(m > 0 && { credit: 0 }) })} />
                  </td>
                  <td className="amount">
                    <MoneyInput
                      value={l.credit}
                      ariaLabel={`Line ${i + 1} credit`}
                      onChange={(m, ok) => update(l.key, { credit: m, badAmount: !ok, ...(m > 0 && { debit: 0 }) })}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey && i === lines.length - 1) {
                          e.preventDefault();
                          addLine();
                        }
                      }}
                    />
                  </td>
                  <td className="del">
                    <button className="btn btn-ghost btn-icon btn-sm" onClick={() => removeLine(l.key)} aria-label={`Remove line ${i + 1}`} tabIndex={-1}>
                      <Icon name="trash" size={15} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td>
                  <button className="btn btn-sm" onClick={addLine}>
                    <Icon name="plus" size={14} /> Add line
                  </button>
                </td>
                <td className="num">Totals</td>
                <td className="num" data-testid="total-debit">{fmt(validation.totalDebit)}</td>
                <td className="num" data-testid="total-credit">{fmt(validation.totalCredit)}</td>
                <td />
              </tr>
              {touched && (
                <tr>
                  <td colSpan={2} className="num muted">Difference</td>
                  <td colSpan={2} className={`num ${diff === 0 ? 'diff-ok' : 'diff-bad'}`}>
                    {diff === 0 ? 'Balanced ✓' : `${fmt(Math.abs(diff))} more ${diff > 0 ? 'debits' : 'credits'}`}
                  </td>
                  <td />
                </tr>
              )}
            </tfoot>
          </table>
        </div>

        {touched && (
          <div className="row wrap small" aria-label="Effect on the accounting equation">
            <span className="muted">Effect on the accounting equation:</span>
            <span className="badge">Assets {sign(effect.assets)}</span>
            <span>=</span>
            <span className="badge">Liabilities {sign(effect.liabilities)}</span>
            <span>+</span>
            <span className="badge">Equity {sign(effect.equity)}</span>
            {effect.assets === effect.liabilities + effect.equity ? <span className="diff-ok">✓ stays in balance</span> : <span className="diff-bad">✗ out of balance</span>}
          </div>
        )}

        {anyBadAmount && <Issues errors={[{ code: 'JE_NOT_WHOLE_MINOR', severity: 'error', message: 'One of the amounts is not a valid number. Use digits with an optional decimal point, e.g. 1250.50.' }]} />}
        {touched && <Issues errors={validation.errors} warnings={validation.warnings} okText={validation.warnings.length === 0 ? 'Ready to post: debits equal credits and every line is valid.' : undefined} />}
        {result && (
          <div className="stack" style={{ gap: 6 }}>
            <Issues okText={`Entry #${result.entryNo} was posted. The ledger, trial balance and statements now include it.`} />
            <Issues warnings={result.warnings} />
          </div>
        )}

        <div className="row">
          <button className="btn btn-post" onClick={() => void doPost()} disabled={!canPost || post.isPending}>
            <Icon name="check" size={16} /> Post entry <kbd>{MOD}+↵</kbd>
          </button>
          <button className="btn" onClick={() => void doSave()} disabled={usedLines.length === 0 || save.isPending}>
            Save draft
          </button>
          <span className="spacer" />
          <button className="btn btn-ghost" onClick={() => { reset(); setResult(null); onDone(); }}>
            Clear
          </button>
        </div>
      </div>
    </div>
  );
}
