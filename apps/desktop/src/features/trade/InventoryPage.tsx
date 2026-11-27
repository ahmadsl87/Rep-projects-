/** Inventory: items, quantities and cost on hand; periodic-system cost of goods sold at period end. */
import { merchAccounts } from '@ledgerlab/db';
import { accountTotals, periodicCogsEntry, type MerchAccounts } from '@ledgerlab/engine';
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
          {!periodic && onHand.length > 0 && (
            <tfoot><tr><td colSpan={3}>Total inventory (agrees with the Merchandise Inventory account)</td><td className="num">{fmt(onHand.reduce((s, r) => s + (r.cost ?? 0), 0))}</td><td /></tr></tfoot>
          )}
        </table>
      </section>
      {services.length > 0 && <p className="muted small">Service items: {services.map((s) => s.name).join(', ')}.</p>}
      {periodic && <PeriodicCogs />}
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
