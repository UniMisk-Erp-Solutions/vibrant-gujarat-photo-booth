import { useTranslation } from '../localization/LanguageContext.js';
import { LANGUAGES } from '../localization/languages.js';
import './LanguageSelector.css';

export default function LanguageSelector() {
  const { language, setLanguage, t } = useTranslation();
  const activeIndex = LANGUAGES.findIndex(({ code }) => code === language);

  return (
    <div
      className="language-selector"
      role="group"
      aria-label={t('language.label')}
      style={{ '--count': LANGUAGES.length, '--active': activeIndex }}
    >
      <span className="language-selector__thumb" aria-hidden="true" />
      {LANGUAGES.map(({ code, label }) => (
        <button
          key={code}
          type="button"
          lang={code}
          className="language-selector__option"
          aria-pressed={language === code}
          onClick={() => setLanguage(code)}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
