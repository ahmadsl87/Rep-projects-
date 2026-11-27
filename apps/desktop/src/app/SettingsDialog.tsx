import { useTranslation } from 'react-i18next';
import { Dialog } from '../components/Dialog';
import { formatMoney } from '@ledgerlab/engine';
import { useSettings, type Settings } from '../lib/settings';

export function SettingsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const { settings, update } = useSettings();
  const themes: Settings['theme'][] = ['system', 'light', 'dark'];
  return (
    <Dialog open={open} title={t('settings.title')} onClose={onClose} footer={<button className="btn btn-primary" onClick={onClose}>{t('actions.close')}</button>}>
      <div className="field">
        <span>{t('settings.theme')}</span>
        <div className="segmented" role="group" aria-label={t('settings.theme')}>
          {themes.map((th) => (
            <button key={th} aria-pressed={settings.theme === th} onClick={() => update({ theme: th })}>
              {t(`settings.${th}`)}
            </button>
          ))}
        </div>
      </div>
      <label className="check">
        <input type="checkbox" checked={settings.accountingNegatives} onChange={(e) => update({ accountingNegatives: e.target.checked })} />
        <span>
          {t('settings.negatives')}{' '}
          <span className="muted small">e.g. {formatMoney(-123450, { accounting: settings.accountingNegatives, symbol: false })}</span>
        </span>
      </label>
      <label className="check">
        <input type="checkbox" checked={settings.showAccountCodes} onChange={(e) => update({ showAccountCodes: e.target.checked })} />
        <span>{t('settings.codes')}</span>
      </label>
      <label className="field">
        <span>{t('settings.language')}</span>
        <select className="input" value={settings.language} disabled>
          <option value="en">English</option>
        </select>
        <span className="muted small">{t('settings.arabicLater')}</span>
      </label>
      <p className="muted small">Each company’s currency is set when the company is created. These preferences apply to this computer only.</p>
    </Dialog>
  );
}
