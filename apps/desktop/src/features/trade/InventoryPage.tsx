/** Inventory: items, quantities and cost on hand; periodic-system cost of goods sold at period end. */
import { merchAccounts } from '@ledgerlab/db';
import { accountTotals, inventoryTurnover, lowerOfCost, periodicCogsEntry, type MerchAccounts } from '@ledgerlab/engine';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Dialog } from '../../components/Dialog';
import { Icon } from '../../components/Icon';
import { Issues } from '../../components/Issues';
import { MoneyInput } from '../../components/MoneyInput';
import { useToast } from '../../components/Toast';
import { useAccountLabel, useMoney } from '../../lib/format';
import { useCompanyInfo, useCompanyMutation, useLedgerData } from '../../session/queries';
import { useOpenSession } from '../../session/SessionContext';
import { useTrade } from './TradePage';

export function InventoryPage() {
  const session = useOpenSession();
  const merch = useTrade();
  const { fmt } = useMoney();
  const { data: info } = useCompanyInfo();
  const { data: onHand = [] } = useQuery({ queryKey: ['company', session.id, 'onhand'], queryFn: () => merch.onHand() });
  const { data: items = [] } = useQuery({ queryKey: ['company', session.id, 'items'], queryFn: () => merch.items() });
  const [adding, setAdding] = useState(false);
  const periodic = info?.inventorySystem === 'periodic';
  const services = items.filter((i) => i.kind === 'service');

  return (
    <div className="page">
      <div className="page-header">
        <div className="titles">
          <h1>Inventory</h1>
          <p className="muted">
            {info ? `${periodic ? 'Periodic' : 'Perpetual'} system · ${({ fifo: 'FIFO', lifo: 'LIFO', wavg: 'weighted average', specific: 'specific identification' } as const)[info.inventoryMethod]} costing.` : ''}{' '}
            {periodic ? 'Quantities are tracked; cost of goods sold is calculated at period end from a count.' : 'The cost of every sale is recorded when it happens.'}
          </p>
        </div>
        <span className="spacer" />
        <button className="btn btn-primary" onClick={() => setAdding(true)}><Icon name="plus" size={16} /> New item</button>
      </div>
      <section className="card table-wrap">
        <table className="grid" aria-label="Inventory items">
          <thead><tr><th>Item</th><th className="num">Sales price</th><th className="num">On hand</th>{!periodic && <th className="num">Cost</th>}{!periodic && <th className="num">Average unit cost</th>}</tr></thead>
          <tbody>
            {onHand.length === 0 && <tr><td colSpan={5} className="muted">No inventory items yet.</td></tr>}
            {onHand.map((r) => (
              <tr key={r.item.id}>
                <td>{r.item.sku} · {r.item.name}</td>
                <td className="num">{r.item.salesPrice !== null ? fmt(r.item.salesPrice) : ''}</td>
                <td className="num" data-testid={`qty-${r.item.sku}`}>{r.qty}</td>
                {!periodic && <td className="num" data-testid={`cost-${r.item.sku}`}>{fmt(r.cost ?? 0)}</td>}
                {!periodic && <td className="num">{r.qty ? fmt(Math.round((r.cost ?? 0) / r.qty)) : ''}</td>}
              </tr>
            ))}
          </tbody>
          {!periodic && onHand.length > 0 && <InventoryFooter itemCost={onHand.reduce((s, r) => s + (r.cost ?? 0), 0)} />}
        </table>
      </section>
      {services.length > 0 && <p className="muted small">Service items: {services.map((s) => s.name).join(', ')}.</p>}
      {periodic && <PeriodicCogs />}
      {!periodic && info?.inventoryMethod !== 'specific' && onHand.length > 0 && <MethodComparisonCard method={info?.inventoryMethod ?? 'fifo'} />}
      {!periodic && onHand.some((r) => r.qty > 0) && <WriteDownCard rows={onHand.filter((r) => r.qty > 0)} />}
      <ItemDialog open={adding} onClose={() => setAdding(false)} />
    </div>
  );
}

function ItemDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const merch = useTrade();
  const toast = useToast();
  const [sku, setSku] = useState('');
  const [name, setName] = useState('');
  const [kind, setKind] = useState<'inventory' | 'service'>('inventory');
  const [price, setPrice] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const add = useCompanyMutation(() => merch.addItem({ sku, name, kind, salesPrice: price }));
  return (
    <Dialog
      open={open}
      title="New item"
      onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn btn-primary" disabled={!sku.trim() || !name.trim()} onClick={async () => {
        try {
          await add.mutateAsync(undefined);
          toast(`Item ${sku} added`);
          setSku(''); setName(''); setPrice(0); setError(null);
          onClose();
        } catch (e) {
          setError(e instanceof Error ? e.message : String(e));
        }
      }}>Save</button></>}
    >
      <div className="form-grid">
        <label className="field"><span>Item number</span><input className="input" value={sku} onChange={(e) => setSku(e.target.value)} autoFocus /></label>
        <label className="field"><span>Name</span><input className="input" value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label className="field"><span>Type</span><select className="input" value={kind} onChange={(e) => setKind(e.target.value as 'inventory' | 'service')}><option value="inventory">Inventory (goods for resale)</option><option value="service">Service</option></select></label>
        <label className="field"><span>Sales price</span><MoneyInput value={price} ariaLabel="Sales price" onChange={setPrice} /></label>
      </div>
      {error && <Issues errors={[{ code: 'DB_REJECTED', severity: 'error', message: error }]} />}
    </Dialog>
  );
}

/** Periodic system: compute cost of goods sold from the ledger and a physical count, and post the period-end entry. */
function PeriodicCogs() {
  const session = useOpenSession();
  const toast = useToast();
  const { fmt } = useMoney();
  const label = useAccountLabel();
  const { data } = useLedgerData();
  const [ending, setEnding] = useState(0);
  const [chosenDate, setDate] = useState('');
  // Default: the end of the period that holds the latest entry.
  const lastDate = data?.entries.at(-1)?.date;
  const defaultDate = (lastDate && data?.periods.find((p) => lastDate >= p.startDate && lastDate <= p.endDate)?.endDate) || data?.periods.find((p) => p.status === 'open')?.endDate || '';
  const date = chosenDate || defaultDate;
  const post = useCompanyMutation((lines: { accountId: string; debit: number; credit: number }[]) => session.file.post({ date, entryType: 'adjusting', memo: 'Periodic inventory: record ending inventory and cost of goods sold', lines }));
  if (!data) return null;
  const { accounts, missing } = merchAccounts(data.chart);
  if (missing.length || !accounts.purchases) return null;
  const totals = accountTotals(data.entries, { to: date || undefined });
  const bal = (id?: string) => {
    const t = id ? totals.get(id) : undefined;
    return t ? t.debit - t.credit : 0;
  };
  const input = {
    beginningInventory: bal(accounts.inventory),
    endingInventory: ending,
    purchases: bal(accounts.purchases),
    purchaseReturns: -bal(accounts.purchaseReturns),
    purchaseDiscounts: -bal(accounts.purchaseDiscounts),
    freightIn: bal(accounts.freightIn),
  };
  const r = periodicCogsEntry(accounts as MerchAccounts, input);
  const rows: [string, number][] = [
    ['Beginning inventory (Merchandise Inventory balance)', input.beginningInventory],
    ['Purchases', input.purchases],
    ['Less: purchase returns and allowances', -input.purchaseReturns],
    ['Less: purchase discounts', -input.purchaseDiscounts],
    ['Add: freight-in', input.freightIn],
    ['Less: ending inventory (count)', -ending],
  ];
  return (
    <section className="card card-body stack" aria-label="Periodic cost of goods sold">
      <h2>Period end: cost of goods sold</h2>
      <div className="form-grid">
        <label className="field"><span>Date</span><input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
        <label className="field"><span>Ending inventory from the physical count</span><MoneyInput value={ending} ariaLabel="Ending inventory" onChange={setEnding} /></label>
      </div>
      <table className="grid fixed" style={{ maxWidth: 620 }}>
        <tbody>
          {rows.map(([l, v]) => <tr key={l}><td>{l}</td><td className="num">{fmt(v)}</td></tr>)}
        </tbody>
        <tfoot><tr><td>Cost of goods sold</td><td className="num" data-testid="periodic-cogs">{fmt(r.cogs)}</td></tr></tfoot>
      </table>
      <table className="grid fixed" style={{ maxWidth: 620 }}>
        <thead><tr><th>Period-end entry</th><th className="num">Debit</th><th className="num">Credit</th></tr></thead>
        <tbody>
          {r.lines.map((l, i) => {
            const a = data.chart.get(l.accountId);
            return <tr key={i}><td className={l.credit ? 'indent' : undefined}>{a ? label(a) : l.accountId}</td><td className="num">{l.debit ? fmt(l.debit) : ''}</td><td className="num">{l.credit ? fmt(l.credit) : ''}</td></tr>;
          })}
        </tbody>
      </table>
      <div>
        <button className="btn btn-post" disabled={ending <= 0 || post.isPending} onClick={async () => {
          const res = await post.mutateAsync(r.lines);
          if (res.ok) toast(`Entry #${res.entry.entryNo} posted: cost of goods sold ${fmt(r.cogs, { symbol: true })}`);
          else toast(res.errors[0]?.message ?? 'Not posted', 'error');
        }}>Post period-end entry</button>
      </div>
    </section>
  );
}

/** Item costs vs the general ledger: any difference comes from journal entries posted directly to inventory (write-downs, shrinkage). */
function InventoryFooter({ itemCost }: { itemCost: number }) {
  const { fmt } = useMoney();
  const { data } = useLedgerData();
  if (!data) return null;
  const { accounts } = merchAccounts(data.chart);
  const t = accounts.inventory ? accountTotals(data.entries).get(accounts.inventory) : undefined;
  const balance = t ? t.debit - t.credit : 0;
  const diff = itemCost - balance;
  return (
    <tfoot>
      <tr><td colSpan={3}>Total cost of items</td><td className="num" data-testid="item-cost-total">{fmt(itemCost)}</td><td /></tr>
      {diff !== 0 && <tr><td colSpan={3} className="small">Less: write-downs and other entries posted directly to Merchandise Inventory</td><td className="num">({fmt(diff)})</td><td /></tr>}
      <tr><td colSpan={3}>Merchandise Inventory account balance</td><td className="num" data-testid="inventory-balance">{fmt(balance)}</td><td /></tr>
    </tfoot>
  );
}

const METHOD_LABEL = { fifo: 'FIFO', lifo: 'LIFO', wavg: 'Moving average' } as const;

/** Module 8: the same purchases and sales costed three ways. */
function MethodComparisonCard({ method }: { method: 'fifo' | 'lifo' | 'wavg' | 'specific' }) {
  const session = useOpenSession();
  const merch = useTrade();
  const { fmt } = useMoney();
  const { data: ledger } = useLedgerData();
  const { data } = useQuery({ queryKey: ['company', session.id, 'method-comparison'], queryFn: () => merch.methodComparison() });
  if (!data || !ledger || data.rows.length === 0) return null;
  const totals = accountTotals(ledger.entries);
  const sum = (pred: (subtype: string) => boolean, sign: 1 | -1) => ledger.chart.accounts.filter((a) => pred(a.subtype)).reduce((s, a) => { const t = totals.get(a.id); return s + (t ? sign * (t.credit - t.debit) : 0); }, 0);
  const netSales = sum((st) => st === 'operating_revenue' || st === 'contra_revenue', 1);
  const methods = ['fifo', 'lifo', 'wavg'] as const;
  return (
    <section className="card card-body stack" aria-label="Cost flow comparison">
      <h2>What if we used another cost flow method?</h2>
      <p className="muted small">The company’s own purchases, sales, returns and discounts, costed three ways (perpetual). Only the split between cost of goods sold and ending inventory changes; the total is the same. Net sales are taken from the ledger. Sales returns keep the cost recorded when they were posted.</p>
      <div className="table-wrap">
        <table className="grid" aria-label="Method comparison">
          <thead><tr><th />{methods.map((m) => <th key={m} className="num">{METHOD_LABEL[m]}{m === method ? ' (in use)' : ''}</th>)}</tr></thead>
          <tbody>
            <tr><td>Net sales</td>{methods.map((m) => <td key={m} className="num">{fmt(netSales)}</td>)}</tr>
            <tr><td>Cost of goods sold</td>{methods.map((m) => <td key={m} className="num" data-testid={`cmp-cogs-${m}`}>{fmt(data.totals[m].cogs)}</td>)}</tr>
            <tr><td><strong>Gross profit</strong></td>{methods.map((m) => <td key={m} className="num"><strong>{fmt(netSales - data.totals[m].cogs)}</strong></td>)}</tr>
            <tr><td>Ending inventory</td>{methods.map((m) => <td key={m} className="num" data-testid={`cmp-end-${m}`}>{fmt(data.totals[m].ending)}</td>)}</tr>
          </tbody>
        </table>
      </div>
      <details>
        <summary className="small">By item</summary>
        <table className="grid">
          <thead><tr><th>Item</th><th className="num">Units on hand</th>{methods.map((m) => <th key={m} className="num">{METHOD_LABEL[m]} COGS / ending</th>)}</tr></thead>
          <tbody>{data.rows.map((r) => <tr key={r.item.id}><td>{r.item.sku}</td><td className="num">{r.qty}</td>{methods.map((m) => <td key={m} className="num">{fmt(r.results[m].cogs)} / {fmt(r.results[m].ending)}</td>)}</tr>)}</tbody>
        </table>
      </details>
      <Turnover cogs={data.totals[method === 'specific' ? 'fifo' : method].cogs} ending={data.totals[method === 'specific' ? 'fifo' : method].ending} />
    </section>
  );
}

function Turnover({ cogs, ending }: { cogs: number; ending: number }) {
  const { fmt } = useMoney();
  const [beginning, setBeginning] = useState(0);
  const avg = (beginning + ending) / 2;
  const t = avg > 0 && cogs > 0 ? inventoryTurnover(cogs, beginning, ending) : null;
  return (
    <div className="form-grid">
      <label className="field"><span>Beginning inventory for the period</span><MoneyInput value={beginning} ariaLabel="Beginning inventory" onChange={setBeginning} /></label>
      <div className="field"><span>Inventory turnover</span><strong className="num" style={{ textAlign: 'start', paddingTop: 6 }} data-testid="turnover">{t ? `${t.turnover.toFixed(2)} times · ${t.days.toFixed(1)} days` : '—'}</strong></div>
      <p className="muted small">Turnover = cost of goods sold ({fmt(cogs)}) ÷ average inventory; days in inventory = 365 ÷ turnover. Use the period the cost of goods sold covers.</p>
    </div>
  );
}

/** Lower of cost and net realizable value, item by item; posts the write-down to cost of goods sold. */
function WriteDownCard({ rows }: { rows: { item: { id: string; sku: string; name: string }; qty: number; cost: number | null }[] }) {
  const session = useOpenSession();
  const toast = useToast();
  const { fmt } = useMoney();
  const { data } = useLedgerData();
  const [nrv, setNrv] = useState<Record<string, number>>({});
  const lastDate = data?.entries.at(-1)?.date ?? '';
  const [chosen, setDate] = useState('');
  const date = chosen || lastDate;
  const post = useCompanyMutation((lines: { accountId: string; debit: number; credit: number }[]) => session.file.post({ date, entryType: 'adjusting', memo: 'Write inventory down to net realizable value (LCNRV)', lines, source: 'inventory' }));
  if (!data) return null;
  const { accounts } = merchAccounts(data.chart);
  const lines = rows.map((r) => {
    const cost = r.cost ?? 0;
    const entered = nrv[r.item.id];
    const value = entered === undefined ? cost : entered;
    return { ...r, cost, nrv: value, ...lowerOfCost(cost, value) };
  });
  const writeDown = lines.reduce((s, l) => s + l.writeDown, 0);
  return (
    <section className="card card-body stack" aria-label="Lower of cost and net realizable value">
      <h2>Year end: lower of cost and net realizable value</h2>
      <p className="muted small">Enter each item’s net realizable value in total (expected selling price less costs to sell, for all units on hand). Items whose NRV is below cost are written down; the loss goes to cost of goods sold.</p>
      <div className="table-wrap">
        <table className="grid" aria-label="LCNRV">
          <thead><tr><th>Item</th><th className="num">Units</th><th className="num">Cost</th><th className="num">NRV</th><th className="num">Lower</th><th className="num">Write-down</th></tr></thead>
          <tbody>
            {lines.map((l) => (
              <tr key={l.item.id}>
                <td>{l.item.sku} · {l.item.name}</td>
                <td className="num">{l.qty}</td>
                <td className="num">{fmt(l.cost)}</td>
                <td className="num" style={{ width: 150 }}><MoneyInput value={l.nrv} ariaLabel={`NRV ${l.item.sku}`} onChange={(m) => setNrv((x) => ({ ...x, [l.item.id]: m }))} /></td>
                <td className="num">{fmt(l.value)}</td>
                <td className="num">{l.writeDown ? fmt(l.writeDown) : ''}</td>
              </tr>
            ))}
          </tbody>
          <tfoot><tr><td colSpan={5}>Total write-down</td><td className="num" data-testid="writedown-total">{fmt(writeDown)}</td></tr></tfoot>
        </table>
      </div>
      <div className="row">
        <label className="field"><span>Date</span><input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
        <span className="spacer" />
        <button className="btn btn-post" disabled={writeDown <= 0 || !accounts.cogs || !accounts.inventory || post.isPending} onClick={async () => {
          const res = await post.mutateAsync([{ accountId: accounts.cogs!, debit: writeDown, credit: 0 }, { accountId: accounts.inventory!, debit: 0, credit: writeDown }]);
          if (res.ok) { toast(`Entry #${res.entry.entryNo} posted: inventory written down by ${fmt(writeDown, { symbol: true })}`); setNrv({}); }
          else toast(res.errors[0]?.message ?? 'Not posted', 'error');
        }}>Post write-down</button>
      </div>
    </section>
  );
}
