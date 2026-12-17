import { ArrowRight } from 'lucide-react';
import Button from '../components/Button.jsx';
import TemplateGrid from '../components/TemplateGrid.jsx';
import { TEMPLATES } from '../data/templates.js';
import { useTranslation } from '../localization/LanguageContext.js';
import './TemplateSelectionPage.css';

export default function TemplateSelectionPage({ selectedIndex, onSelect, onContinue }) {
  const { t } = useTranslation();
  const chosen = TEMPLATES[selectedIndex];

  return (
    <section className="screen selection">
      <TemplateGrid
        // The heading is the first row of the list, so it scrolls away with the cards
        header={
          <>
            <h1>{t('selection.title')}</h1>
            <p>{t('selection.subtitle')}</p>
          </>
        }
        templates={TEMPLATES}
        selectedId={chosen.id}
        onSelect={(id) => onSelect(TEMPLATES.findIndex((template) => template.id === id))}
      />

      <div className="selection__action">
        <p className="selection__chosen">
          <span>{t('selection.selected')}</span> {t(`templates.${chosen.id}.name`)}
        </p>
        <Button wide trailingIcon={ArrowRight} onClick={onContinue}>
          {t('selection.continue')}
        </Button>
      </div>
    </section>
  );
}
