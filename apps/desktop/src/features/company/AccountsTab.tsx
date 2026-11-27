import { CompanyFileError } from '@ledgerlab/db';
import { accountBalance, accountTotals, SUBTYPES, type Account, type AccountSubtype } from '@ledgerlab/engine';
import { useState } from 'react';
import { Dialog } from '../../components/Dialog';
import { Icon } from '../../components/Icon';
import { useToast } from '../../components/Toast';
import { TYPE_LABEL, useMoney } from '../../lib/format';
import { useCompanyMutation, useLedgerData } from '../../session/queries';
import { useOpenSession } from '../../session/SessionContext';

const TYPES: Account['type'][] = ['asset', 'liability', 'equity', 'revenue', 'expense'];

export function AccountsTab() {
  const { data } = useLedgerData();
  const { fmt } = useMoney();
  const [editing, setEditing] = useState<Account | 'new' | null>(null);
  const [showInactive, setShowInactive] = useState(false);
  if (!data) return null;
  const totals = accountTotals(data.entries);

  return (
    <div className="stack">
      <div className="page-header">
        <div className="titles">
          <h1>Chart of accounts</h1>
          <p className="muted">Each account’s type decides its normal balance and where it appears on the statements.</p>
        </div>
        <span className="spacer" />
        <label className="check small"><input type="checkbox" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} /> Show inactive</label>
        <button className="btn btn-primary" onClick={() => setEditing('new')}><Icon name="plus" size={16} /> New account</button>
      </div>
      {TYPES.map((type) => {
        const accounts = data.chart.accounts.filter((a) => a.type === type && (showInactive || a.isActive));
        if (accounts.length === 0) return null;
        return (
          <section key={type} className="card table-wrap">
            <table className="grid" aria-label={`${TYPE_LABEL[type]} accounts`}>
              <thead>
                <tr>
                  <th style={{ width: 70 }}>No.</th>
                  <th>{TYPE_LABEL[type]} accounts</th>
                  <th>Classification</th>
                  <th>Normal balance</th>
                  <th className="num">Balance</th>
                </tr>
              </thead>
              <tbody>
                {accounts.map((a) => (
                  <tr key={a.id} className="clickable" onClick={() => setEditing(a)} title={a.description}>
                    <td className="faint">{a.code}</td>
                    <td>
                      {a.name} {!a.isActive && <span className="badge locked">Inactive</span>} {a.isTemporary && <span className="badge">Temporary</span>}
                    </td>
                    <td className="muted small">{SUBTYPES[a.subtype].label}</td>
                    <td className="small">{a.normalBalance === 'debit' ? 'Debit' : 'Credit'}</td>
                    <td className="num">{fmt(accountBalance(a, totals))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        );
      })}
      <AccountDialog account={editing} accounts={data.chart.accounts} onClose={() => setEditing(null)} />
    </div>
  );
}

function AccountDialog({ account, accounts, onClose }: { account: Account | 'new' | null; accounts: readonly Account[]; onClose: () => void }) {
  const session = useOpenSession();
  const toast = useToast();
  const isNew = account === 'new';
  const existing = account && account !== 'new' ? account : null;
  const [form, setForm] = useState({ code: '', name: '', subtype: 'operating_expense' as AccountSubtype, contraOfId: '', description: '', isActive: true });
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const key = isNew ? 'new' : existing?.id ?? null;
  if (key !== loadedFor) {
    setLoadedFor(key);
    setError(null);
    setForm(
      existing
        ? { code: existing.code, name: existing.name, subtype: existing.subtype, contraOfId: existing.contraOfId ?? '', description: existing.description ?? '', isActive: existing.isActive }
        : { code: '', name: '', subtype: 'operating_expense', contraOfId: '', description: '', isActive: true },
    );
  }

  const save = useCompanyMutation(async () => {
    const base = { code: form.code.trim(), name: form.name.trim(), subtype: form.subtype, ...(form.description.trim() && { description: form.description.trim() }), ...(SUBTYPES[form.subtype].contra && form.contraOfId && { contraOfId: form.contraOfId }) };
    if (isNew) return session.file.addAccount({ id: `acct_${form.code.trim()}_${Date.now().toString(36)}`, ...base });
    return session.file.updateAccount(existing!.id, { ...base, isActive: form.isActive });
  });

  const submit = async () => {
    try {
      await save.mutateAsync(undefined);
      toast(isNew ? `Account ${form.code} added` : `Account ${form.code} updated`);
      onClose();
    } catch (e) {
      setError(e instanceof CompanyFileError ? e.message.replace(/^Invalid chart of accounts:\n- /, '') : String(e));
    }
  };

  const info = SUBTYPES[form.subtype];
  const parents = accounts.filter((a) => a.type === info.type && !a.isContra && !a.isHeader);

  return (
    <Dialog
      open={account !== null}
      title={isNew ? 'New account' : `Edit account ${existing?.code ?? ''}`}
      onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn btn-primary" onClick={() => void submit()} disabled={!form.code.trim() || !form.name.trim()}>Save</button></>}
    >
      <div className="form-grid">
        <label className="field"><span>Account number</span><input className="input" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} autoFocus /></label>
        <label className="field"><span>Name</span><input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
      </div>
      <label className="field">
        <span>Classification</span>
        <select className="input" value={form.subtype} onChange={(e) => setForm({ ...form, subtype: e.target.value as AccountSubtype })}>
          {TYPES.map((t) => (
            <optgroup key={t} label={TYPE_LABEL[t]}>
              {(Object.keys(SUBTYPES) as AccountSubtype[]).filter((st) => SUBTYPES[st].type === t).map((st) => <option key={st} value={st}>{SUBTYPES[st].label}</option>)}
            </optgroup>
          ))}
        </select>
        <span className="muted small">
          {TYPE_LABEL[info.type]} · normal {info.normal} balance{info.contra ? ' · contra account (reduces a related account)' : ''}{info.temporary ? ' · temporary: closed to retained earnings at year end' : ''}
        </span>
      </label>
      {info.contra && (info.type === 'asset' || info.type === 'liability') && (
        <label className="field">
          <span>Presented against</span>
          <select className="input" value={form.contraOfId} onChange={(e) => setForm({ ...form, contraOfId: e.target.value })}>
            <option value="">(none)</option>
            {parents.map((a) => <option key={a.id} value={a.id}>{a.code} {a.name}</option>)}
          </select>
        </label>
      )}
      <label className="field"><span>Description (shown as help)</span><textarea className="input" rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></label>
      {!isNew && (
        <label className="check"><input type="checkbox" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} /> Active (inactive accounts cannot receive postings)</label>
      )}
      {error && <ul className="issues"><li className="issue error"><Icon name="alert" size={16} /><span className="issue-text">{error}</span></li></ul>}
    </Dialog>
  );
}
