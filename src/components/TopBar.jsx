import { ArrowLeft } from 'lucide-react';
import { useTranslation } from '../localization/LanguageContext.js';
import './TopBar.css';

// Without onBack the Back button is hidden, but keeps its space so the title stays centred
export default function TopBar({ onBack }) {
  const { t } = useTranslation();

  return (
    <header className="topbar">
      <button
        type="button"
        className={`topbar__back${onBack ? '' : ' topbar__back--hidden'}`}
        onClick={onBack}
        disabled={!onBack}
        aria-hidden={!onBack || undefined}
        tabIndex={onBack ? undefined : -1}
      >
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
