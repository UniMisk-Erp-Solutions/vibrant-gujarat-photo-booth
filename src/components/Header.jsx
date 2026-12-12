import { Leaf } from 'lucide-react';
import { useTranslation } from '../localization/LanguageContext.js';
import './Header.css';

export default function Header() {
  const { t } = useTranslation();

  return (
    <header className="header">
      <span className="header__mark">
        <Leaf aria-hidden="true" strokeWidth={1.5} />
      </span>
      <p className="header__event">{t('brand.event')}</p>
      <p className="header__product">{t('brand.product')}</p>
    </header>
  );
}
