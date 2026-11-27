/**
 * Customers (A/R) and Vendors (A/P): contacts with open balances, documents,
 * and the business forms (invoice / bill, receive payment / pay bills, credit
 * memo / vendor credit). Every form shows its journal entry live
 * ("Show me the entry") from the same preview that posting uses.
 */
import { merchOf, type Contact, type DocType, type DocumentInput, type DocumentPreview, type Item, type OpenDocument } from '@ledgerlab/db';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { AccountPicker } from '../../components/AccountPicker';
import { Dialog } from '../../components/Dialog';
import { Icon } from '../../components/Icon';
import { Issues } from '../../components/Issues';
import { MoneyInput } from '../../components/MoneyInput';
import { useToast } from '../../components/Toast';
import { formatDate, todayIso, useAccountLabel, useMoney } from '../../lib/format';
import { useCompanyMutation, useLedgerData } from '../../session/queries';
import { useOpenSession } from '../../session/SessionContext';

type Side = 'customer' | 'vendor';
type FormKind = 'sale' | 'payment' | 'return';

const WORDS: Record<Side, { title: string; doc: DocType; pay: DocType; ret: DocType; docName: string; payName: string; retName: string; other: string }> = {
  customer: { title: 'Customers', doc: 'invoice', pay: 'receipt', ret: 'credit_memo', docName: 'Invoice', payName: 'Receive payment', retName: 'Credit memo (return)', other: 'Accounts receivable' },
  vendor: { title: 'Vendors', doc: 'bill', pay: 'payment', ret: 'vendor_credit', docName: 'Bill', payName: 'Pay bills', retName: 'Vendor credit (return)', other: 'Accounts payable' },
};

export function useTrade() {
  const session = useOpenSession();
  return useMemo(() => merchOf(session.file), [session.file]);
}

export function TradePage({ side }: { side: Side }) {
  const session = useOpenSession();
  const merch = useTrade();
  const w = WORDS[side];
  const { fmt } = useMoney();
  const { data: contacts = [] } = useQuery({ queryKey: ['company', session.id, 'contacts', side], queryFn: () => merch.contacts(side) });
  const { data: open = [] } = useQuery({ queryKey: ['company', session.id, 'open', w.doc], queryFn: () => merch.openDocuments(w.doc as 'invoice' | 'bill') });
  const { data: docs = [] } = useQuery({ queryKey: ['company', session.id, 'documents', side], queryFn: async () => (await merch.documents()).filter((d) => [w.doc, w.pay, w.ret].includes(d.type)) });
  const [form, setForm] = useState<FormKind | null>(null);
  const [adding, setAdding] = useState(false);
  const balance = (c: Contact) => open.filter((d) => d.contactId === c.id).reduce((s, d) => s + d.open, 0);
  const name = (id: string) => contacts.find((c) => c.id === id)?.name ?? '';

  return (
    <div className="page">
      <div className="page-header">
        <div className="titles">
          <h1>{w.title}</h1>
          <p className="muted">{w.other}: every {w.docName.toLowerCase()} and payment here posts a journal entry. Turn on “Show me the entry” in any form to see it.</p>
        </div>
        <span className="spacer" />
        <button className="btn" onClick={() => setAdding(true)}><Icon name="plus" size={16} /> New {side}</button>
        <button className="btn btn-primary" onClick={() => setForm('sale')} disabled={contacts.length === 0}>{w.docName}</button>
        <button className="btn" onClick={() => setForm('payment')} disabled={open.every((d) => d.open === 0)}>{w.payName}</button>
        <button className="btn" onClick={() => setForm('return')} disabled={open.length === 0}>{w.retName}</button>
      </div>
      <div className="grid-2">
        <section className="card table-wrap">
          <table className="grid" aria-label={w.title}>
            <thead><tr><th>{side === 'customer' ? 'Customer' : 'Vendor'}</th><th>Terms</th><th className="num">Open balance</th></tr></thead>
            <tbody>
              {contacts.length === 0 && <tr><td colSpan={3} className="muted">No {side}s yet. Add one to start.</td></tr>}
              {contacts.map((c) => <tr key={c.id}><td>{c.name}</td><td className="small">{c.terms ?? '—'}</td><td className="num">{fmt(balance(c))}</td></tr>)}
            </tbody>
            <tfoot><tr><td colSpan={2}>Total</td><td className="num" data-testid={`${side}-total`}>{fmt(open.reduce((s, d) => s + d.open, 0))}</td></tr></tfoot>
          </table>
        </section>
        <section className="card table-wrap">
          <table className="grid" aria-label="Documents">
            <thead><tr><th>Date</th><th>No.</th><th>{side === 'customer' ? 'Customer' : 'Vendor'}</th><th className="num">Amount</th><th>Status</th></tr></thead>
            <tbody>
              {docs.length === 0 && <tr><td colSpan={5} className="muted">No documents yet.</td></tr>}
              {[...docs].reverse().map((d) => {
                const o = open.find((x) => x.id === d.id);
                return (
                  <tr key={d.id}>
                    <td className="nowrap">{formatDate(d.date)}</td>
                    <td>{d.docNo}</td>
                    <td>{name(d.contactId)}</td>
                    <td className="num">{fmt(d.total)}</td>
                    <td>{o ? (o.open === 0 ? <span className="badge ok">Paid</span> : <span className="badge closed">Open {fmt(o.open)}</span>) : <span className="badge">Posted</span>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      </div>
      <ContactDialog side={side} open={adding} onClose={() => setAdding(false)} />
      {form && <DocumentDialog side={side} kind={form} contacts={contacts} open={open} onClose={() => setForm(null)} />}
    </div>
  );
}

function ContactDialog({ side, open, onClose }: { side: Side; open: boolean; onClose: () => void }) {
  const merch = useTrade();
  const toast = useToast();
  const [name, setName] = useState('');
  const [terms, setTerms] = useState('2/10, n/30');
  const [error, setError] = useState<string | null>(null);
  const add = useCompanyMutation(() => merch.addContact({ kind: side, name, terms }));
  return (
    <Dialog
      open={open}
      title={`New ${side}`}
      onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn btn-primary" disabled={!name.trim()} onClick={async () => {
        try {
          await add.mutateAsync(undefined);
          toast(`${name} added`);
          setName('');
          setError(null);
          onClose();
        } catch (e) {
          setError(e instanceof Error ? e.message : String(e));
        }
      }}>Save</button></>}
    >
      <label className="field"><span>Name</span><input className="input" value={name} onChange={(e) => setName(e.target.value)} autoFocus /></label>
      <label className="field"><span>Default credit terms</span><input className="input" value={terms} onChange={(e) => setTerms(e.target.value)} placeholder="2/10, n/30" /><span className="muted small">e.g. “2/10, n/30” or “n/30”.</span></label>
      {error && <Issues errors={[{ code: 'DB_REJECTED', severity: 'error', message: error }]} />}
    </Dialog>
  );
}

interface LineState {
  itemId: string;
  accountId: string;
  qty: number;
  price: number;
}

function DocumentDialog({ side, kind, contacts, open, onClose }: { side: Side; kind: FormKind; contacts: Contact[]; open: OpenDocument[]; onClose: () => void }) {
  const session = useOpenSession();
  const merch = useTrade();
  const toast = useToast();
  const { fmt } = useMoney();
  const label = useAccountLabel();
  const { data: ledger } = useLedgerData();
  const { data: items = [] } = useQuery({ queryKey: ['company', session.id, 'items'], queryFn: () => merch.items() });
  const w = WORDS[side];
  const [contactId, setContactId] = useState(contacts[0]?.id ?? '');
  const [date, setDate] = useState(() => ledger?.periods.find((p) => p.status === 'open' && todayIso() >= p.startDate && todayIso() <= p.endDate) ? todayIso() : (ledger?.periods.find((p) => p.status === 'open')?.startDate ?? todayIso()));
  const [lines, setLines] = useState<LineState[]>([{ itemId: items[0]?.id ?? '', accountId: '', qty: 1, price: 0 }]);
  const [freight, setFreight] = useState(0);
  const [apps, setApps] = useState<Record<string, { on: boolean; amount: number; discount: boolean }>>({});
  const [sourceDocId, setSourceDocId] = useState('');
  const [returns, setReturns] = useState<Record<string, number>>({});
  const [show, setShow] = useState(true);
  const [preview, setPreview] = useState<DocumentPreview | null>(null);
  const contactOpen = open.filter((d) => d.contactId === contactId);
  const sourceLines = useQuery({ queryKey: ['company', session.id, 'docLines', sourceDocId], enabled: !!sourceDocId, queryFn: async () => (await merch.documents()).find((d) => d.id === sourceDocId)?.lines ?? [] });

  const input: DocumentInput | null = useMemo(() => {
    if (!contactId) return null;
    if (kind === 'sale') {
      const ls = lines.filter((l) => l.itemId || l.accountId);
      return w.doc === 'invoice'
        ? { type: 'invoice', date, contactId, lines: ls.map((l) => ({ ...(l.itemId && { itemId: l.itemId }), ...(l.accountId && { accountId: l.accountId }), qty: l.qty, unitPrice: l.price })) }
        : { type: 'bill', date, contactId, lines: ls.map((l) => ({ ...(l.itemId && { itemId: l.itemId }), ...(l.accountId && { accountId: l.accountId }), qty: l.qty, unitCost: l.price })), ...(freight > 0 && { freight }) };
    }
    if (kind === 'payment') {
      return { type: w.pay as 'receipt' | 'payment', date, contactId, applications: Object.entries(apps).filter(([, a]) => a.on).map(([docId, a]) => ({ docId, amount: a.amount, takeDiscount: a.discount })) };
    }
    return { type: w.ret as 'credit_memo' | 'vendor_credit', date, contactId, sourceDocId, lines: Object.entries(returns).filter(([, q]) => q > 0).map(([sourceLineId, qty]) => ({ sourceLineId, qty })) };
  }, [kind, w, date, contactId, lines, freight, apps, sourceDocId, returns]);

  useEffect(() => {
    let live = true;
    if (!input) return;
    void merch.preview(input).then((p) => live && setPreview(p));
    return () => {
      live = false;
    };
  }, [merch, JSON.stringify(input)]);

  const post = useCompanyMutation(() => merch.post(input!));
  const submit = async () => {
    const r = await post.mutateAsync(undefined);
    if (r.ok) {
      toast(`${r.docNo} posted as journal entry #${r.entry.entryNo}`);
      onClose();
    } else toast(r.errors[0]?.message ?? 'Not posted', 'error');
  };

  const title = kind === 'sale' ? `New ${w.docName.toLowerCase()}` : kind === 'payment' ? w.payName : w.retName;
  const pickItem = (i: number, id: string) => {
    const item = items.find((x) => x.id === id);
    setLines((ls) => ls.map((l, j) => (j === i ? { ...l, itemId: id, accountId: '', price: side === 'customer' ? (item?.salesPrice ?? l.price) : l.price } : l)));
  };

  return (
    <Dialog
      open
      wide
      title={title}
      onClose={onClose}
      footer={
        <>
          <label className="check small" style={{ marginInlineEnd: 'auto' }}><input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} /> Show me the entry</label>
          <button className="btn" onClick={onClose}>Cancel</button>
          <button className="btn btn-post" disabled={!preview?.ok || post.isPending} onClick={() => void submit()}><Icon name="check" size={16} /> Post</button>
        </>
      }
    >
      <div className="form-grid">
        <label className="field"><span>{side === 'customer' ? 'Customer' : 'Vendor'}</span>
          <select className="input" value={contactId} onChange={(e) => { setContactId(e.target.value); setApps({}); setSourceDocId(''); setReturns({}); }}>
            {contacts.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
        <label className="field"><span>Date</span><input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
      </div>

      {kind === 'sale' && (
        <>
          <table className="grid je-lines">
            <thead><tr><th>Item</th><th>or account</th><th className="num">Qty</th><th className="num">{side === 'customer' ? 'Unit price' : 'Unit cost'}</th><th className="num">Amount</th><th /></tr></thead>
            <tbody>
              {lines.map((l, i) => (
                <tr key={i}>
                  <td>
                    <select className="input" aria-label={`Line ${i + 1} item`} value={l.itemId} onChange={(e) => pickItem(i, e.target.value)}>
                      <option value="">(no item)</option>
                      {items.map((it: Item) => <option key={it.id} value={it.id}>{it.sku} · {it.name}</option>)}
                    </select>
                  </td>
                  <td>{!l.itemId && ledger ? <AccountPicker chart={ledger.chart} value={l.accountId} onChange={(id) => setLines((ls) => ls.map((x, j) => (j === i ? { ...x, accountId: id } : x)))} ariaLabel={`Line ${i + 1} account`} /> : <span className="faint small">from item</span>}</td>
                  <td className="amount"><input className="input num" type="number" min={1} aria-label={`Line ${i + 1} quantity`} value={l.qty} onChange={(e) => setLines((ls) => ls.map((x, j) => (j === i ? { ...x, qty: Math.max(0, Math.floor(Number(e.target.value))) } : x)))} /></td>
                  <td className="amount"><MoneyInput value={l.price} ariaLabel={`Line ${i + 1} price`} onChange={(m) => setLines((ls) => ls.map((x, j) => (j === i ? { ...x, price: m } : x)))} /></td>
                  <td className="num">{fmt(l.qty * l.price)}</td>
                  <td className="del"><button className="btn btn-ghost btn-icon btn-sm" aria-label={`Remove line ${i + 1}`} onClick={() => setLines((ls) => (ls.length > 1 ? ls.filter((_, j) => j !== i) : ls))}><Icon name="trash" size={14} /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="row">
            <button className="btn btn-sm" onClick={() => setLines((ls) => [...ls, { itemId: '', accountId: '', qty: 1, price: 0 }])}><Icon name="plus" size={14} /> Add line</button>
            {side === 'vendor' && <label className="row small freight-field" style={{ marginInlineStart: 'auto' }}>Freight (FOB shipping point) <span className="freight-input"><MoneyInput value={freight} ariaLabel="Freight" onChange={setFreight} /></span></label>}
          </div>
        </>
      )}

      {kind === 'payment' && (
        <table className="grid">
          <thead><tr><th>Apply</th><th>Document</th><th>Date</th><th>Terms</th><th className="num">Open</th><th className="num">Amount</th><th>Take discount</th></tr></thead>
          <tbody>
            {contactOpen.filter((d) => d.open > 0).length === 0 && <tr><td colSpan={7} className="muted">Nothing open for this {side}.</td></tr>}
            {contactOpen.filter((d) => d.open > 0).map((d) => {
              const a = apps[d.id] ?? { on: false, amount: d.open, discount: true };
              const set = (patch: Partial<typeof a>) => setApps((x) => ({ ...x, [d.id]: { ...a, ...patch } }));
              return (
                <tr key={d.id}>
                  <td><input type="checkbox" aria-label={`Apply to ${d.docNo}`} checked={a.on} onChange={(e) => set({ on: e.target.checked })} /></td>
                  <td>{d.docNo}</td><td className="nowrap">{formatDate(d.date)}</td><td className="small">{d.terms}</td><td className="num">{fmt(d.open)}</td>
                  <td className="amount"><MoneyInput value={a.amount} ariaLabel={`Amount for ${d.docNo}`} onChange={(m) => set({ amount: m })} /></td>
                  <td><input type="checkbox" aria-label={`Discount on ${d.docNo}`} checked={a.discount} onChange={(e) => set({ discount: e.target.checked })} /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}

      {kind === 'return' && (
        <>
          <label className="field"><span>Returned from</span>
            <select className="input" value={sourceDocId} onChange={(e) => { setSourceDocId(e.target.value); setReturns({}); }}>
              <option value="">Choose {side === 'customer' ? 'an invoice' : 'a bill'}…</option>
              {contactOpen.map((d) => <option key={d.id} value={d.id}>{d.docNo} · {formatDate(d.date)} · open {fmt(d.open)}</option>)}
            </select>
          </label>
          {sourceLines.data && (
            <table className="grid">
              <thead><tr><th>Line</th><th className="num">Qty</th><th className="num">Unit price</th><th className="num">Return qty</th></tr></thead>
              <tbody>
                {sourceLines.data.map((l) => (
                  <tr key={l.id}><td>{l.description}</td><td className="num">{l.qty}</td><td className="num">{fmt(l.unitPrice ?? 0)}</td>
                    <td className="amount"><input className="input num" type="number" min={0} max={l.qty ?? 0} aria-label={`Return quantity for ${l.description}`} value={returns[l.id] ?? 0} onChange={(e) => setReturns((r) => ({ ...r, [l.id]: Math.max(0, Math.floor(Number(e.target.value))) }))} /></td></tr>
                ))}
              </tbody>
            </table>
          )}
        </>
      )}

      {preview && !preview.ok && preview.errors.length > 0 && <Issues errors={preview.errors} />}
      {preview?.ok && (
        <div className="row"><strong>Total: <span data-testid="doc-total">{fmt(preview.total, { symbol: true })}</span></strong>{preview.dueDate && <span className="muted small">Due {formatDate(preview.dueDate)}</span>}</div>
      )}
      {show && preview?.ok && ledger && (
        <section className="card" aria-label="Show me the entry">
          <div className="card-head"><Icon name="journal" size={16} /><h3>Show me the entry</h3></div>
          <div className="card-body stack">
            <table className="grid fixed">
              <thead><tr><th>{date} · {title}</th><th className="num">Debit</th><th className="num">Credit</th></tr></thead>
              <tbody>
                {preview.journal.map((l, i) => {
                  const a = ledger.chart.get(l.accountId);
                  return <tr key={i}><td className={l.credit ? 'indent' : undefined}>{a ? label(a) : l.accountId}</td><td className="num">{l.debit ? fmt(l.debit) : ''}</td><td className="num">{l.credit ? fmt(l.credit) : ''}</td></tr>;
                })}
              </tbody>
            </table>
            {preview.notes.map((n, i) => <p key={i} className="muted small">{n}</p>)}
          </div>
        </section>
      )}
    </Dialog>
  );
}
