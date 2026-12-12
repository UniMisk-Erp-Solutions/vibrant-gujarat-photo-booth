import { ArrowLeft } from 'lucide-react';
import { useTranslation } from '../localization/LanguageContext.js';
import './TopBar.css';

export default function TopBar({ onBack }) {
  const { t } = useTranslation();

  return (
    <header className="topbar">
      <button type="button" className="topbar__back" onClick={onBack}>
        <ArrowLeft aria-hidden="true" />
        <span>{t('nav.back')}</span>
      </button>
      <div className="topbar__brand">
        <p className="topbar__event">{t('brand.event')}</p>
        <p className="topbar__product">{t('brand.product')}</p>
      </div>
    </header>
  );
}
