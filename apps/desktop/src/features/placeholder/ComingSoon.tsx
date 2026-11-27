import { useTranslation } from 'react-i18next';
import type { ViewId } from '../../app/nav';
import { NAV } from '../../app/nav';
import { Icon } from '../../components/Icon';

const PLANS: Partial<Record<ViewId, { module: string; items: string[] }>> = {
  customers: { module: 'Module 6 (merchandising) and Module 7 (receivables)', items: ['Invoices and receipts with “Show me the entry”', 'Customer balances and A/R aging', 'Credit terms and sales discounts'] },
  vendors: { module: 'Module 6 (merchandising) and Module 10 (liabilities)', items: ['Bills and payments with “Show me the entry”', 'Vendor balances', 'Purchase discounts and freight terms'] },
  inventory: { module: 'Module 8 (inventories and cost of goods sold)', items: ['Specific identification, FIFO, LIFO, weighted average', 'Perpetual and periodic side by side', 'Lower of cost or NRV, inventory errors, turnover'] },
  fixedAssets: { module: 'Module 9 (plant and intangible assets)', items: ['Fixed-asset register', 'Straight-line, units-of-output and declining-balance depreciation', 'Disposals, impairment and amortization'] },
  banking: { module: 'Module 7 (financial assets)', items: ['Bank reconciliation', 'Petty cash', 'Marketable securities'] },
  learn: { module: 'Learning framework (M3) and every module after it', items: ['Concept explanations and worked examples', 'Guided practice with step hints', 'Auto-graded exercises that explain why an entry is wrong', 'Progress by module'] },
};

export function ComingSoon({ view }: { view: ViewId }) {
  const { t } = useTranslation();
  const nav = NAV.find((n) => n.id === view);
  const plan = PLANS[view];
  return (
    <div className="page">
      <div className="card card-body coming stack">
        <div className="row"><Icon name={nav?.icon ?? 'info'} size={24} /><h1>{t(`nav.${view}`)}</h1><span className="badge">Coming in {nav?.comingIn}</span></div>
        {plan && (
          <>
            <p className="muted">Part of {plan.module}. Until then, record these transactions as journal entries.</p>
            <ul>{plan.items.map((i) => <li key={i}>{i}</li>)}</ul>
          </>
        )}
      </div>
    </div>
  );
}
