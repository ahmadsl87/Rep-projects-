import { useState } from 'react';
import { Icon } from '../../components/Icon';
import { useToast } from '../../components/Toast';
import { ENTRY_TYPE_LABEL, formatDate, useMoney } from '../../lib/format';
import { useCompanyMutation, useDrafts, useLedgerData } from '../../session/queries';
import { useOpenSession } from '../../session/SessionContext';
import { AdjustmentsWizard } from './AdjustmentsWizard';
import { EntryForm, type DraftToEdit } from './EntryForm';
import { JournalList } from './JournalList';

type Tab = 'new' | 'adjust' | 'list' | 'drafts';

export function JournalPage({ tab, onTab }: { tab: Tab; onTab: (t: Tab) => void }) {
  const { data } = useLedgerData();
  const { data: drafts = [] } = useDrafts();
  const [editing, setEditing] = useState<DraftToEdit | null>(null);
  if (!data) return null;

  return (
    <div className="page">
      <div className="page-header">
        <div className="titles">
          <h1>Journal</h1>
          <p className="muted">Record transactions as debits and credits. Posting updates every ledger and report at once.</p>
        </div>
      </div>
      <div className="tabs" role="tablist">
        <button className="tab" role="tab" aria-selected={tab === 'new'} onClick={() => onTab('new')}>{editing ? 'Edit draft' : 'New entry'}</button>
        <button className="tab" role="tab" aria-selected={tab === 'adjust'} onClick={() => onTab('adjust')}>Adjusting entries</button>
        <button className="tab" role="tab" aria-selected={tab === 'list'} onClick={() => onTab('list')}>General journal<span className="count">{data.entries.length}</span></button>
        <button className="tab" role="tab" aria-selected={tab === 'drafts'} onClick={() => onTab('drafts')}>Drafts<span className="count">{drafts.length}</span></button>
      </div>
      {tab === 'new' && <EntryForm chart={data.chart} periods={data.periods} editing={editing} onDone={() => setEditing(null)} />}
      {tab === 'adjust' && <AdjustmentsWizard chart={data.chart} periods={data.periods} entries={data.entries} />}
      {tab === 'list' && <JournalList chart={data.chart} entries={data.entries} periods={data.periods} />}
      {tab === 'drafts' && (
        <DraftList
          onEdit={(d) => {
            setEditing(d);
            onTab('new');
          }}
        />
      )}
    </div>
  );
}

function DraftList({ onEdit }: { onEdit: (d: DraftToEdit) => void }) {
  const session = useOpenSession();
  const toast = useToast();
  const { fmt } = useMoney();
  const { data: drafts = [] } = useDrafts();
  const postDraft = useCompanyMutation((id: string) => session.file.postDraft(id));
  const del = useCompanyMutation((id: string) => session.file.deleteDraft(id));

  if (drafts.length === 0)
    return (
      <div className="card empty">
        <Icon name="journal" size={28} />
        <p>No drafts. Use “Save draft” on an entry you want to finish later. Drafts do not affect any balance.</p>
      </div>
    );

  return (
    <div className="card table-wrap">
      <table className="grid" aria-label="Draft entries">
        <thead>
          <tr><th>Date</th><th>Type</th><th>Explanation</th><th className="num">Lines</th><th className="num">Debits</th><th /></tr>
        </thead>
        <tbody>
          {drafts.map((d) => (
            <tr key={d.id}>
              <td className="nowrap">{formatDate(d.draft.date)}</td>
              <td>{d.draft.entryType !== 'standard' ? <span className={`badge ${d.draft.entryType}`}>{ENTRY_TYPE_LABEL[d.draft.entryType]}</span> : 'Standard'}</td>
              <td>{d.draft.memo ?? <span className="faint">(no explanation)</span>}</td>
              <td className="num">{d.draft.lines.length}</td>
              <td className="num">{fmt(d.draft.lines.reduce((s, l) => s + l.debit, 0))}</td>
              <td>
                <div className="row" style={{ justifyContent: 'flex-end' }}>
                  <button className="btn btn-sm" onClick={() => onEdit({ id: d.id, draft: d.draft })}>Edit</button>
                  <button
                    className="btn btn-sm btn-post"
                    onClick={async () => {
                      const r = await postDraft.mutateAsync(d.id);
                      if (r.ok) toast(`Entry #${r.entry.entryNo} posted`);
                      else toast(r.errors[0]?.message ?? 'Not posted', 'error');
                    }}
                  >
                    Post
                  </button>
                  <button className="btn btn-sm btn-ghost btn-danger" aria-label="Delete draft" onClick={() => void del.mutateAsync(d.id)}>
                    <Icon name="trash" size={14} />
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
