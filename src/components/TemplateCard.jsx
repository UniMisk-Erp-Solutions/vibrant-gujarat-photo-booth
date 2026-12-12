import { Check } from 'lucide-react';
import { useTranslation } from '../localization/LanguageContext.js';
import './TemplateCard.css';

export default function TemplateCard({ template, number, selected, onSelect }) {
  const { t } = useTranslation();
  const { id, image, focus, credit } = template;

  return (
    <button type="button" className="card" aria-pressed={selected} onClick={onSelect}>
      <img className="card__image" src={image} style={{ objectPosition: focus }} alt="" />
      <span className="card__shade" />
      {selected && (
        <span className="card__chosen">
          <Check aria-hidden="true" />
          {t('selection.selected')}
        </span>
      )}
      <span className="card__text">
        <span className="card__number" aria-hidden="true">
          {String(number).padStart(2, '0')}
        </span>
        <span className="card__name">{t(`templates.${id}.name`)}</span>
        <span className="card__description">{t(`templates.${id}.description`)}</span>
        <span className="card__source">
          {credit
            ? `${t('common.photo')}: ${credit.author} · ${credit.license}`
            : t('common.artwork')}
        </span>
      </span>
    </button>
  );
}
