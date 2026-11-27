import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '../components/Icon';
import { useToast } from '../components/Toast';
import { CompanyPage } from '../features/company/CompanyPage';
import { JournalPage } from '../features/journal/JournalPage';
import { LearnPage } from '../features/learn/LearnPage';
import { LedgerPage } from '../features/ledger/LedgerPage';
import { ComingSoon } from '../features/placeholder/ComingSoon';
import { ReportsPage } from '../features/reports/ReportsPage';
import { ALT, useHotkey } from '../lib/shortcuts';
import { useCompanyInfo, useLedgerData } from '../session/queries';
import { useSession, useOpenSession } from '../session/SessionContext';
import { parsePracticeRef } from '@ledgerlab/content';
import { PracticePage } from '../features/practice/PracticePage';
import { BankingPage } from '../features/banking/BankingPage';
import { FixedAssetsPage } from '../features/assets/FixedAssetsPage';
import { InventoryPage } from '../features/trade/InventoryPage';
import { TradePage } from '../features/trade/TradePage';
import { NAV, PRACTICE_NAV, type ViewId } from './nav';
import { SettingsDialog } from './SettingsDialog';
import { ShortcutsDialog } from './ShortcutsDialog';

const LAST_VIEW = 'ledgerlab.lastView';
const initialView = (): ViewId => {
  try {
    const v = localStorage.getItem(LAST_VIEW) as ViewId | null;
    return v && NAV.some((n) => n.id === v) ? v : 'company';
  } catch {
    return 'company';
  }
};

export function Shell() {
  const { t } = useTranslation();
  const session = useOpenSession();
  const { platform, close } = useSession();
  const toast = useToast();
  const { data: info } = useCompanyInfo();
  const { data: ledger } = useLedgerData();
  const [view, setViewState] = useState<ViewId>(initialView);
  const [showSettings, setShowSettings] = useState(false);
  const [showKeys, setShowKeys] = useState(false);
  const [journalTab, setJournalTab] = useState<'new' | 'adjust' | 'list' | 'drafts'>('new');

  const practice = parsePracticeRef(info?.exerciseRef);
  const practiceKey = info?.exerciseRef ?? null;
  // Open a practice-set company on its workspace.
  useEffect(() => {
    if (practiceKey && parsePracticeRef(practiceKey)) setViewState('practice');
  }, [practiceKey]);

  const setView = (v: ViewId) => {
    setViewState(v);
    try {
      localStorage.setItem(LAST_VIEW, v);
    } catch {
      /* ignore */
    }
  };

  // Alt+1 … Alt+0 jump to sidebar sections; ? shows all shortcuts.
  useHotkey(
    NAV.map((n, i) => ({ code: `Digit${(i + 1) % 10}`, alt: true, inInputs: true })),
    (e) => {
      const n = Number(e.code.slice(5));
      const item = NAV[(n + 9) % 10];
      if (item) setView(item.id);
    },
  );
  useHotkey({ code: 'Slash', shift: true }, () => setShowKeys(true));
  useHotkey({ code: 'KeyN', alt: true, inInputs: true }, () => {
    setView('journal');
    setJournalTab('new');
  });

  const backup = async () => {
    try {
      const where = await platform.backup(session);
      if (where) toast(`Backup saved: ${where}`);
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e), 'error');
    }
  };

  const openPeriod = ledger?.periods.find((p) => p.status === 'open');
  const page = (() => {
    switch (view) {
      case 'company':
        return <CompanyPage onNavigate={setView} onBackup={backup} />;
      case 'journal':
        return <JournalPage tab={journalTab} onTab={setJournalTab} />;
      case 'ledger':
        return <LedgerPage />;
      case 'reports':
        return <ReportsPage />;
      case 'learn':
        return <LearnPage />;
      case 'customers':
        return <TradePage key="customer" side="customer" />;
      case 'vendors':
        return <TradePage key="vendor" side="vendor" />;
      case 'inventory':
        return <InventoryPage />;
      case 'banking':
        return <BankingPage />;
      case 'fixedAssets':
        return <FixedAssetsPage />;
      case 'practice':
        return practice ? (
          <PracticePage
            set={practice.set}
            seed={practice.seed}
            onNavigate={(v) => {
              if (v === 'journal' || v === 'adjust') {
                setJournalTab(v === 'adjust' ? 'adjust' : 'new');
                setView('journal');
              } else setView(v);
            }}
          />
        ) : (
          <CompanyPage onNavigate={setView} onBackup={backup} />
        );
      default:
        return <ComingSoon view={view} />;
    }
  })();

  return (
    <div className="app">
      <nav className="sidebar" aria-label="Main">
        <div className="brand">
          <img src="/icon.png" alt="" />
          <span>{t('app.name')}</span>
        </div>
        {practice && (
          <button className="nav-item" aria-current={view === 'practice' ? 'page' : undefined} onClick={() => setView('practice')}>
            <Icon name={PRACTICE_NAV.icon} />
            <span className="label">{t('nav.practice')}</span>
          </button>
        )}
        {NAV.map((n, i) => (
          <button key={n.id} className="nav-item" aria-current={view === n.id ? 'page' : undefined} onClick={() => setView(n.id)} title={`${t(`nav.${n.id}`)} (${ALT}+${(i + 1) % 10})`}>
            <Icon name={n.icon} />
            <span className="label">{t(`nav.${n.id}`)}</span>
            {n.comingIn ? <span className="soon">{n.comingIn}</span> : <kbd>{ALT}{(i + 1) % 10}</kbd>}
          </button>
        ))}
        <div className="nav-sep" />
        <button className="nav-item" onClick={() => setShowKeys(true)}>
          <Icon name="keyboard" />
          <span className="label">Shortcuts</span>
          <kbd>?</kbd>
        </button>
        <button className="nav-item" onClick={() => setShowSettings(true)}>
          <Icon name="settings" />
          <span className="label">{t('settings.title')}</span>
        </button>
        <div className="sidebar-foot">All examples and companies are original teaching material.</div>
      </nav>

      <div className="main">
        <header className="topbar">
          <Icon name="company" />
          <span className="company-name">{session.label}</span>
          {info && <span className="badge">{info.currency}</span>}
          {openPeriod && <span className="muted small">First open period: {openPeriod.startDate.slice(0, 7)}</span>}
          <span className="spacer" />
          <button className="btn btn-sm" onClick={backup}>
            <Icon name="download" size={15} /> {t('actions.backup')}
          </button>
          <button className="btn btn-sm btn-ghost" onClick={() => void close()}>
            <Icon name="logout" size={15} /> {t('actions.closeCompany')}
          </button>
        </header>
        {!session.persistent && <div className="banner">{t('start.browserNote')}</div>}
        <main className="content">{page}</main>
      </div>

      <SettingsDialog open={showSettings} onClose={() => setShowSettings(false)} />
      <ShortcutsDialog open={showKeys} onClose={() => setShowKeys(false)} />
    </div>
  );
}
