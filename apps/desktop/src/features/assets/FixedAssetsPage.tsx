/**
 * Fixed assets (Module 9): the register, each asset's depreciation schedule,
 * posting depreciation through a date, units-of-output depreciation, and
 * disposals with the gain or loss.
 */
import { fixedAssetsOf, specOf, type FixedAssetStatus } from '@ledgerlab/db';
import { accumulatedThrough, depreciationSchedule, disposal, type DepreciationMethod } from '@ledgerlab/engine';
import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { Dialog } from '../../components/Dialog';
import { Icon } from '../../components/Icon';
import { Issues } from '../../components/Issues';
import { MoneyInput } from '../../components/MoneyInput';
import { useToast } from '../../components/Toast';
import { formatDate, useMoney } from '../../lib/format';
import { useCompanyMutation, useLedgerData } from '../../session/queries';
import { useOpenSession } from '../../session/SessionContext';

const METHOD: Record<DepreciationMethod, string> = { straight_line: 'Straight-line', declining_balance: 'Declining balance', units_of_output: 'Units of output' };

function useAssets() {
  const session = useOpenSession();
  const fa = useMemo(() => fixedAssetsOf(session.file), [session.file]);
  const q = useQuery({ queryKey: ['company', session.id, 'fixed-assets'], queryFn: () => fa.list() });
  return { fa, assets: q.data ?? [] };
}

export function FixedAssetsPage() {
  const { fmt } = useMoney();
  const { assets } = useAssets();
  const { data } = useLedgerData();
  const [adding, setAdding] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [disposing, setDisposing] = useState<FixedAssetStatus | null>(null);
  const current = assets.find((a) => a.id === selected) ?? null;
  const acct = (id: string) => data?.chart.get(id);
  return (
    <div className="page">
      <div className="page-header">
        <div className="titles">
          <h1>Fixed assets</h1>
          <p className="muted">Plant and intangible assets with their depreciation (or amortization). Partial years use whole months: an asset placed in service on or before the 15th starts that month, otherwise the next month.</p>
        </div>
        <span className="spacer" />
        <button className="btn btn-primary" onClick={() => setAdding(true)}><Icon name="plus" size={16} /> New asset</button>
      </div>
      <section className="card table-wrap">
        <table className="grid" aria-label="Fixed-asset register">
          <thead><tr><th>Tag</th><th>Asset</th><th>Account</th><th>Method</th><th>In service</th><th className="num">Cost</th><th className="num">Accumulated</th><th className="num">Book value</th><th /></tr></thead>
          <tbody>
            {assets.length === 0 && <tr><td colSpan={9} className="muted">No assets yet. Record the purchase in the journal (or on a bill), then add the asset here.</td></tr>}
            {assets.map((a) => (
              <tr key={a.id} className={a.id === selected ? 'selected' : undefined}>
                <td><button className="btn btn-ghost btn-sm" onClick={() => setSelected(a.id === selected ? null : a.id)}>{a.tag}</button></td>
                <td>{a.name}{a.disposedOn && <span className="badge void" style={{ marginInlineStart: 6 }}>Disposed {formatDate(a.disposedOn)}</span>}</td>
                <td className="small">{acct(a.assetAccountId)?.name}</td>
                <td className="small">{METHOD[a.method]}{a.method === 'declining_balance' && a.factor ? ` (${a.factor * 100}%)` : ''} · {a.lifeYears} yrs</td>
                <td className="nowrap">{formatDate(a.inService)}</td>
                <td className="num">{fmt(a.cost)}</td>
                <td className="num" data-testid={`fa-accum-${a.tag}`}>{fmt(a.accumulated)}</td>
                <td className="num" data-testid={`fa-bv-${a.tag}`}>{a.disposedOn ? '' : fmt(a.bookValue)}</td>
                <td>{!a.disposedOn && <button className="btn btn-sm" onClick={() => setDisposing(a)}>Dispose…</button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <PostDepreciation />
      {current && <Schedule asset={current} />}
      <AssetDialog open={adding} onClose={() => setAdding(false)} />
      {disposing && <DisposeDialog asset={disposing} onClose={() => setDisposing(null)} />}
    </div>
  );
}

function PostDepreciation() {
  const session = useOpenSession();
  const toast = useToast();
  const { fmt } = useMoney();
  const { fa } = useAssets();
  const { data } = useLedgerData();
  const lastDate = data?.entries.at(-1)?.date;
  const defaultDate = (lastDate && data?.periods.find((p) => lastDate >= p.startDate && lastDate <= p.endDate)?.endDate) || '';
  const [chosen, setDate] = useState('');
  const date = chosen || defaultDate;
  const { data: due = [] } = useQuery({ queryKey: ['company', session.id, 'fa-due', date], queryFn: () => (date ? fa.due(date) : Promise.resolve([])) });
  const post = useCompanyMutation(() => fa.depreciateThrough(date));
  const total = due.reduce((s, d) => s + d.amount, 0);
  return (
    <section className="card card-body stack" aria-label="Post depreciation">
      <h2>Post depreciation</h2>
      <div className="row">
        <label className="field"><span>Through</span><input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
        <span className="spacer" />
        <strong className="num" data-testid="fa-due-total">{fmt(total, { symbol: true })}</strong>
        <button className="btn btn-post" disabled={total <= 0 || post.isPending} onClick={async () => {
          const r = await post.mutateAsync(undefined);
          if (r.ok) toast(`Entry #${r.entries[0]!.entryNo} posted: depreciation ${fmt(total, { symbol: true })}`);
          else toast(r.errors[0]?.message ?? 'Not posted', 'error');
        }}>Post depreciation</button>
      </div>
      {due.length > 0 ? (
        <ul className="small">{due.map((d) => <li key={d.asset.id}>{d.asset.tag} {d.asset.name}: {fmt(d.amount)}</li>)}</ul>
      ) : (
        <p className="muted small">Nothing due for time-based assets through this date. Units-of-output assets are depreciated from the units produced (see the asset’s schedule).</p>
      )}
    </section>
  );
}

function Schedule({ asset }: { asset: FixedAssetStatus }) {
  const toast = useToast();
  const { fmt } = useMoney();
  const { fa } = useAssets();
  const { data } = useLedgerData();
  const fyEnd = Number(data?.fiscalYears[0]?.endDate.slice(5, 7) ?? 12);
  const [units, setUnits] = useState('');
  const [date, setDate] = useState('');
  const record = useCompanyMutation(() => fa.recordUnits(asset.id, date, Number(units)));
  const rows = asset.method === 'units_of_output' ? [] : depreciationSchedule(specOf(asset), { fiscalYearEndMonth: fyEnd });
  return (
    <section className="card card-body stack" aria-label={`Schedule ${asset.tag}`}>
      <h2>{asset.tag} · {asset.name}</h2>
      <p className="muted small">Cost {fmt(asset.cost)}, salvage {fmt(asset.salvage)}, {asset.lifeYears} years, {METHOD[asset.method].toLowerCase()}{asset.method === 'declining_balance' && asset.factor ? ` at ${asset.factor} ÷ ${asset.lifeYears} = ${((asset.factor / asset.lifeYears) * 100).toFixed(1)}% a year` : ''}.</p>
      {asset.method === 'units_of_output' ? (
        <>
          <p className="small">Rate per unit: ({fmt(asset.cost)} − {fmt(asset.salvage)}) ÷ {asset.totalUnits?.toLocaleString()} units = {((asset.cost - asset.salvage) / (asset.totalUnits ?? 1) / 100).toFixed(4)} per unit. Accumulated so far {fmt(asset.accumulated)}.</p>
          {!asset.disposedOn && (
            <div className="row">
              <label className="field"><span>Date</span><input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
              <label className="field"><span>Units produced</span><input className="input" inputMode="numeric" value={units} onChange={(e) => setUnits(e.target.value.replace(/\D/g, ''))} /></label>
              <button className="btn btn-post" disabled={!date || !units || record.isPending} onClick={async () => {
                const r = await record.mutateAsync(undefined);
                if (r.ok) { toast(`Entry #${r.entries[0]!.entryNo} posted`); setUnits(''); }
                else toast(r.errors[0]?.message ?? 'Not posted', 'error');
              }}>Record depreciation</button>
            </div>
          )}
        </>
      ) : (
        <div className="table-wrap">
          <table className="grid" aria-label="Depreciation schedule">
            <thead><tr><th>Year ending</th><th className="num">Months</th><th className="num">Depreciation</th><th className="num">Accumulated</th><th className="num">Book value</th></tr></thead>
            <tbody>{rows.map((r) => <tr key={r.periodEnd}><td>{formatDate(r.periodEnd)}</td><td className="num">{r.months}</td><td className="num">{fmt(r.depreciation)}</td><td className="num">{fmt(r.accumulated)}</td><td className="num">{fmt(r.bookValue)}</td></tr>)}</tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function AssetDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const toast = useToast();
  const { fa } = useAssets();
  const { data } = useLedgerData();
  const accounts = data?.chart.accounts.filter((a) => a.isActive && !a.isHeader) ?? [];
  const assetAccts = accounts.filter((a) => a.subtype === 'ppe' || a.subtype === 'intangible');
  const contra = accounts.filter((a) => a.subtype === 'contra_asset');
  const expenses = accounts.filter((a) => a.type === 'expense');
  const [f, setF] = useState({ tag: '', name: '', assetAccountId: '', accumAccountId: '', expenseAccountId: '', cost: 0, salvage: 0, lifeYears: '5', method: 'straight_line' as DepreciationMethod, factor: '2', totalUnits: '', inService: '' });
  const [error, setError] = useState<string | null>(null);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));
  const assetId = f.assetAccountId || assetAccts[0]?.id || '';
  const assetAcct = data?.chart.get(assetId);
  const accumId = f.accumAccountId || contra.find((c) => c.contraOfId === assetId)?.id || '';
  const expenseId = f.expenseAccountId || expenses.find((e) => (assetAcct?.subtype === 'intangible' ? /Amortization Expense/i : /Depreciation Expense/i).test(e.name))?.id || '';
  const add = useCompanyMutation(() =>
    fa.add({ tag: f.tag, name: f.name, assetAccountId: assetId, accumAccountId: accumId, expenseAccountId: expenseId, cost: f.cost, salvage: f.salvage, lifeYears: Number(f.lifeYears), method: f.method, factor: f.method === 'declining_balance' ? Number(f.factor) : null, totalUnits: f.method === 'units_of_output' ? Number(f.totalUnits) : null, inService: f.inService }),
  );
  const sel = (label: string, value: string, list: typeof accounts, on: (v: string) => void) => (
    <label className="field"><span>{label}</span><select className="input" value={value} onChange={(e) => on(e.target.value)}><option value="">Choose…</option>{list.map((a) => <option key={a.id} value={a.id}>{a.code} {a.name}</option>)}</select></label>
  );
  return (
    <Dialog
      open={open}
      title="New fixed asset"
      onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn btn-primary" disabled={!f.tag.trim() || !f.name.trim() || !f.inService || f.cost <= 0} onClick={async () => {
        try {
          await add.mutateAsync(undefined);
          toast(`Asset ${f.tag} added`);
          setError(null);
          onClose();
        } catch (e) {
          setError(e instanceof Error ? e.message : String(e));
        }
      }}>Save</button></>}
    >
      <div className="form-grid">
        <label className="field"><span>Asset tag</span><input className="input" value={f.tag} onChange={(e) => set('tag', e.target.value)} autoFocus /></label>
        <label className="field"><span>Description</span><input className="input" value={f.name} onChange={(e) => set('name', e.target.value)} /></label>
        {sel('Asset account', assetId, assetAccts, (v) => setF((x) => ({ ...x, assetAccountId: v, accumAccountId: '', expenseAccountId: '' })))}
        {sel('Accumulated depreciation account', accumId, contra, (v) => set('accumAccountId', v))}
        {sel('Expense account', expenseId, expenses, (v) => set('expenseAccountId', v))}
        <label className="field"><span>Placed in service</span><input className="input" type="date" value={f.inService} onChange={(e) => set('inService', e.target.value)} /></label>
        <label className="field"><span>Cost</span><MoneyInput value={f.cost} ariaLabel="Cost" onChange={(m) => set('cost', m)} /></label>
        <label className="field"><span>Salvage value</span><MoneyInput value={f.salvage} ariaLabel="Salvage value" onChange={(m) => set('salvage', m)} /></label>
        <label className="field"><span>Useful life (years)</span><input className="input" inputMode="numeric" value={f.lifeYears} onChange={(e) => set('lifeYears', e.target.value.replace(/\D/g, ''))} /></label>
        <label className="field"><span>Method</span><select className="input" value={f.method} onChange={(e) => set('method', e.target.value as DepreciationMethod)}>{Object.entries(METHOD).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        {f.method === 'declining_balance' && <label className="field"><span>Rate factor</span><select className="input" value={f.factor} onChange={(e) => set('factor', e.target.value)}><option value="2">Double-declining (200%)</option><option value="1.5">150% declining</option></select></label>}
        {f.method === 'units_of_output' && <label className="field"><span>Estimated total units</span><input className="input" inputMode="numeric" value={f.totalUnits} onChange={(e) => set('totalUnits', e.target.value.replace(/\D/g, ''))} /></label>}
      </div>
      {error && <Issues errors={[{ code: 'DB_REJECTED', severity: 'error', message: error }]} />}
    </Dialog>
  );
}

function DisposeDialog({ asset, onClose }: { asset: FixedAssetStatus; onClose: () => void }) {
  const toast = useToast();
  const { fmt } = useMoney();
  const { fa } = useAssets();
  const { data } = useLedgerData();
  const [date, setDate] = useState('');
  const [proceeds, setProceeds] = useState(0);
  const fyEnd = Number(data?.fiscalYears[0]?.endDate.slice(5, 7) ?? 12);
  const chart = data?.chart;
  const find = (re: RegExp) => chart?.accounts.find((a) => a.isActive && re.test(a.name))?.id ?? '';
  const cashId = chart?.byRole('cash_default')?.id ?? '';
  const dispose = useCompanyMutation(() => fa.dispose({ assetId: asset.id, date, proceeds, cashAccountId: cashId, gainAccountId: find(/^Gain on Disposal/i), lossAccountId: find(/^Loss on Disposal/i) }));
  let preview: { catchUp: number; bookValue: number; gainLoss: number } | null = null;
  if (date && date >= asset.inService) {
    const catchUp = asset.method === 'units_of_output' ? 0 : Math.max(0, accumulatedThrough(specOf(asset), date, { fiscalYearEndMonth: fyEnd }) - asset.accumulated);
    const r = disposal({ cost: asset.cost, accumulated: asset.accumulated + catchUp, proceeds });
    preview = { catchUp, ...r };
  }
  return (
    <Dialog open title={`Dispose of ${asset.tag} · ${asset.name}`} onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn btn-post" disabled={!preview || dispose.isPending} onClick={async () => {
      const r = await dispose.mutateAsync(undefined);
      if (r.ok) { toast(`Disposal posted (entry #${r.entries.at(-1)!.entryNo})`); onClose(); }
      else toast(r.errors[0]?.message ?? 'Not posted', 'error');
    }}>Post disposal</button></>}>
      <div className="form-grid">
        <label className="field"><span>Date</span><input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
        <label className="field"><span>Cash received (0 if retired or scrapped)</span><MoneyInput value={proceeds} ariaLabel="Proceeds" onChange={setProceeds} /></label>
      </div>
      {preview && (
        <table className="grid fixed">
          <tbody>
            <tr><td>Depreciation from {asset.lastPosted ? formatDate(asset.lastPosted) : 'the start'} to the disposal date (posted first)</td><td className="num">{fmt(preview.catchUp)}</td></tr>
            <tr><td>Book value at disposal: {fmt(asset.cost)} − {fmt(asset.accumulated + preview.catchUp)}</td><td className="num">{fmt(preview.bookValue)}</td></tr>
            <tr><td><strong>{preview.gainLoss >= 0 ? 'Gain' : 'Loss'} on disposal</strong></td><td className="num" data-testid="fa-gainloss"><strong>{fmt(Math.abs(preview.gainLoss))}</strong></td></tr>
          </tbody>
        </table>
      )}
    </Dialog>
  );
}
