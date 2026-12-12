import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import Button from '../components/Button.jsx';
import TemplateCarousel from '../components/TemplateCarousel.jsx';
import { TEMPLATES } from '../data/templates.js';
import { useTranslation } from '../localization/LanguageContext.js';
import './TemplateSelectionPage.css';

export default function TemplateSelectionPage({ selectedIndex, onSelect, onContinue }) {
  const { t } = useTranslation();

  return (
    <section className="screen selection">
      <div className="selection__heading">
        <h1>{t('selection.title')}</h1>
        <p>{t('selection.subtitle')}</p>
      </div>

      <TemplateCarousel templates={TEMPLATES} selectedIndex={selectedIndex} onSelect={onSelect} />

      <div className="selection__pager">
        <button
          type="button"
          aria-label={t('selection.previous')}
          disabled={selectedIndex === 0}
          onClick={() => onSelect(selectedIndex - 1)}
        >
          <ChevronLeft aria-hidden="true" />
        </button>
        <div className="selection__position">
          <p aria-live="polite">
            {selectedIndex + 1} / {TEMPLATES.length}
          </p>
          <span style={{ '--progress': (selectedIndex + 1) / TEMPLATES.length }} />
          <p className="selection__hint">{t('selection.swipe')}</p>
        </div>
        <button
          type="button"
          aria-label={t('selection.next')}
          disabled={selectedIndex === TEMPLATES.length - 1}
          onClick={() => onSelect(selectedIndex + 1)}
        >
          <ChevronRight aria-hidden="true" />
        </button>
      </div>

      <div className="selection__action">
        <Button wide trailingIcon={ArrowRight} onClick={onContinue}>
          {t('selection.continue')}
        </Button>
      </div>
    </section>
  );
}
