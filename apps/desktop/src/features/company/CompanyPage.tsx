import { useState } from 'react';
import type { ViewId } from '../../app/nav';
import { AccountsTab } from './AccountsTab';
import { AuditTab } from './AuditTab';
import { OverviewTab } from './OverviewTab';
import { PeriodsTab } from './PeriodsTab';

type Tab = 'overview' | 'accounts' | 'periods' | 'audit';
const TABS: [Tab, string][] = [
  ['overview', 'Overview'],
  ['accounts', 'Chart of accounts'],
  ['periods', 'Periods & year-end'],
  ['audit', 'Audit trail'],
];

export function CompanyPage({ onNavigate, onBackup }: { onNavigate: (v: ViewId) => void; onBackup: () => void }) {
  const [tab, setTab] = useState<Tab>('overview');
  return (
    <div className="page">
      <div className="tabs" role="tablist">
        {TABS.map(([id, label]) => (
          <button key={id} className="tab" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>{label}</button>
        ))}
      </div>
      {tab === 'overview' && <OverviewTab onNavigate={onNavigate} onBackup={onBackup} />}
      {tab === 'accounts' && <AccountsTab />}
      {tab === 'periods' && <PeriodsTab />}
      {tab === 'audit' && <AuditTab />}
    </div>
  );
}
