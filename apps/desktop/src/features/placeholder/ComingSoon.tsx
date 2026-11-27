import { useTranslation } from 'react-i18next';
import type { ViewId } from '../../app/nav';
import { NAV } from '../../app/nav';
import { Icon } from '../../components/Icon';

const PLANS: Partial<Record<ViewId, { module: string; items: string[] }>> = {
  fixedAssets: { module: 'Module 9 (plant and intangible assets)', items: ['Fixed-asset register', 'Straight-line, units-of-output and declining-balance depreciation', 'Disposals, impairment and amortization'] },
  banking: { module: 'Module 7 (financial assets)', items: ['Bank reconciliation', 'Petty cash', 'Marketable securities'] },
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
