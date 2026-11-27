import { CEDAR_LANE, CHART_TEMPLATES, SUMMIT_TRAIL, type ChartTemplateId } from '@ledgerlab/content';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Dialog } from '../components/Dialog';
import { Icon } from '../components/Icon';
import { useToast } from '../components/Toast';
import { OpenError, type NewCompanyOptions } from '../platform';
import { forgetRecent, recentFiles } from '../platform/recent';
import { useSession } from '../session/SessionContext';

const YEARS = [2025, 2026, 2027, 2028];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export function StartScreen({ onLearn }: { onLearn: () => void }) {
  const { t } = useTranslation();
  const { platform, setSession } = useSession();
  const toast = useToast();
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problems, setProblems] = useState<string[] | null>(null);
  const recent = platform.kind === 'desktop' ? recentFiles() : [];

  const run = async (fn: () => Promise<Awaited<ReturnType<typeof platform.openCompany>>>) => {
    setBusy(true);
    try {
      const s = await fn();
      if (s) setSession(s);
    } catch (e) {
      if (e instanceof OpenError) setProblems(e.problems.length ? e.problems : [e.message]);
      else toast(e instanceof Error ? e.message : String(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  const demo = () =>
    run(() =>
      platform.createCompany({
        name: CEDAR_LANE.name,
        template: CEDAR_LANE.chartTemplate,
        legalForm: 'corporation',
        industry: CEDAR_LANE.industry,
        currency: 'USD',
        firstFiscalYearStart: CEDAR_LANE.firstFiscalYearStart,
        post: CEDAR_LANE.transactions,
        drafts: CEDAR_LANE.adjustments,
      }),
    );

  const demoMerch = () =>
    run(() =>
      platform.createCompany({
        name: SUMMIT_TRAIL.name,
        template: SUMMIT_TRAIL.chartTemplate,
        legalForm: 'corporation',
        industry: SUMMIT_TRAIL.industry,
        currency: 'USD',
        firstFiscalYearStart: SUMMIT_TRAIL.firstFiscalYearStart,
        inventorySystem: SUMMIT_TRAIL.inventorySystem,
        inventoryMethod: SUMMIT_TRAIL.inventoryMethod,
        script: SUMMIT_TRAIL,
      }),
    );

  return (
    <main className="start">
      <div className="card start-card">
        <section className="start-hero">
          <img src="/icon.png" alt="" />
          <h1>{t('app.name')}</h1>
          <p>{t('app.tagline')}</p>
          <ul>
            <li>Record transactions in a working company file.</li>
            <li>Watch the ledger, trial balance and statements update as you post.</li>
            <li>Every error is explained in plain language.</li>
          </ul>
        </section>
        <section className="start-actions" aria-busy={busy}>
          <button className="choice" onClick={() => setCreating(true)} disabled={busy}>
            <span className="ico"><Icon name="plus" /></span>
            <span><strong>{t('start.create')}</strong><span className="muted small">Start from a chart of accounts for a service business, merchandiser or corporation.</span></span>
          </button>
          <button className="choice" onClick={() => run(() => platform.openCompany())} disabled={busy}>
            <span className="ico"><Icon name="folder" /></span>
            <span><strong>{t('start.open')}</strong><span className="muted small">Open a .llco file. It is checked for damage and tampering before it opens.</span></span>
          </button>
          <button className="choice" onClick={demo} disabled={busy}>
            <span className="ico"><Icon name="sparkle" /></span>
            <span><strong>{t('start.demo')}</strong><span className="muted small">{t('start.demoHint')}</span></span>
          </button>
          <button className="choice" onClick={demoMerch} disabled={busy}>
            <span className="ico"><Icon name="sparkle" /></span>
            <span><strong>{t('start.demoMerch')}</strong><span className="muted small">{t('start.demoMerchHint')}</span></span>
          </button>
          <button className="choice" onClick={onLearn} disabled={busy}>
            <span className="ico"><Icon name="learn" /></span>
            <span><strong>{t('start.learn')}</strong><span className="muted small">{t('start.learnHint')}</span></span>
          </button>
          {recent.length > 0 && (
            <div className="stack" style={{ gap: 4 }}>
              <h3 className="muted small">{t('start.recent')}</h3>
              {recent.map((r) => (
                <div key={r.path} className="row">
                  <button className="btn btn-ghost" style={{ justifyContent: 'flex-start', flex: 1 }} onClick={() => run(() => platform.openPath!(r.path))} title={r.path}>
                    <Icon name="company" size={16} /> {r.name}
                  </button>
                  <button className="btn btn-ghost btn-icon btn-sm" aria-label={`Remove ${r.name} from recent files`} onClick={() => { forgetRecent(r.path); setProblems(null); }}>
                    <Icon name="x" size={14} />
                  </button>
                </div>
              ))}
            </div>
          )}
          {platform.kind === 'browser' && <p className="muted small">{t('start.browserNote')}</p>}
        </section>
      </div>

      <NewCompanyDialog open={creating} onClose={() => setCreating(false)} onCreate={(o) => { setCreating(false); void run(() => platform.createCompany(o)); }} />

      <Dialog open={problems !== null} title="This file can’t be opened" onClose={() => setProblems(null)} footer={<button className="btn btn-primary" onClick={() => setProblems(null)}>OK</button>}>
        <p>LedgerLab checked the file and found problems. It was not opened, so nothing in it was changed.</p>
        <ul className="issues">
          {(problems ?? []).map((p) => (
            <li key={p} className="issue error"><Icon name="alert" size={16} /><span className="issue-text">{p}</span></li>
          ))}
        </ul>
      </Dialog>
    </main>
  );
}

function NewCompanyDialog({ open, onClose, onCreate }: { open: boolean; onClose: () => void; onCreate: (o: NewCompanyOptions) => void }) {
  const [name, setName] = useState('');
  const [template, setTemplate] = useState<ChartTemplateId>('service');
  const [currency, setCurrency] = useState<'USD' | 'LBP'>('USD');
  const [system, setSystem] = useState<'perpetual' | 'periodic'>('perpetual');
  const [method, setMethod] = useState<'fifo' | 'lifo' | 'wavg' | 'specific'>('fifo');
  const [month, setMonth] = useState(1);
  const [year, setYear] = useState(2026);
  const valid = name.trim().length > 0;

  const submit = () => {
    if (!valid) return;
    onCreate({
      name: name.trim(),
      template,
      legalForm: 'corporation',
      industry: template === 'service' ? 'service' : 'merchandising',
      currency,
      firstFiscalYearStart: `${year}-${String(month).padStart(2, '0')}-01`,
      ...(template !== 'service' && { inventorySystem: system, inventoryMethod: method }),
    });
  };

  return (
    <Dialog
      open={open}
      title="Create a company"
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" onClick={submit} disabled={!valid}>Create company</button>
        </>
      }
    >
      <form className="stack" onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <label className="field">
          <span>Company name</span>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} autoFocus placeholder="e.g. Harbor View Bike Repair" />
        </label>
        <fieldset className="field" style={{ border: 0, padding: 0, margin: 0 }}>
          <span>Chart of accounts</span>
          {Object.values(CHART_TEMPLATES).map((tpl) => (
            <label key={tpl.id} className="check">
              <input type="radio" name="template" checked={template === tpl.id} onChange={() => setTemplate(tpl.id)} />
              <span><strong>{tpl.name}</strong> <span className="muted small">({tpl.accounts.length} accounts): {tpl.description}</span></span>
            </label>
          ))}
        </fieldset>
        <div className="form-grid">
          <label className="field">
            <span>Fiscal year starts</span>
            <div className="row">
              <select className="input" value={month} onChange={(e) => setMonth(Number(e.target.value))} aria-label="Start month">
                {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
              </select>
              <select className="input" value={year} onChange={(e) => setYear(Number(e.target.value))} aria-label="Start year">
                {YEARS.map((y) => <option key={y}>{y}</option>)}
              </select>
            </div>
          </label>
          <label className="field">
            <span>Currency</span>
            <select className="input" value={currency} onChange={(e) => setCurrency(e.target.value as 'USD' | 'LBP')}>
              <option value="USD">US dollar (USD, 2 decimals)</option>
              <option value="LBP">Lebanese pound (LBP, no decimals)</option>
            </select>
          </label>
        </div>
        {template !== 'service' && (
          <div className="form-grid">
            <label className="field">
              <span>Inventory system</span>
              <select className="input" value={system} onChange={(e) => setSystem(e.target.value as 'perpetual' | 'periodic')}>
                <option value="perpetual">Perpetual (cost recorded at each sale)</option>
                <option value="periodic">Periodic (cost from a count at period end)</option>
              </select>
            </label>
            <label className="field">
              <span>Cost flow</span>
              <select className="input" value={method} onChange={(e) => setMethod(e.target.value as typeof method)}>
                <option value="fifo">FIFO</option>
                <option value="lifo">LIFO</option>
                <option value="wavg">Weighted (moving) average</option>
                {system === 'perpetual' && <option value="specific">Specific identification</option>}
              </select>
            </label>
          </div>
        )}
        <button type="submit" hidden />
      </form>
    </Dialog>
  );
}
