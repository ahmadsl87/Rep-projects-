import { LearnPage } from '../features/learn/LearnPage';

/** Learn without opening a company (from the start screen). */
export function LearnStandalone({ onExit }: { onExit: () => void }) {
  return (
    <div className="main" style={{ height: '100%' }}>
      <header className="topbar">
        <img src="/icon.png" alt="" width={24} height={24} />
        <span className="company-name">LedgerLab · Learn</span>
        <span className="spacer" />
        <button className="btn btn-sm" onClick={onExit}>← Start screen</button>
      </header>
      <main className="content">
        <LearnPage />
      </main>
    </div>
  );
}
