import { Check, MapPin } from 'lucide-react';
import { useTranslation } from '../localization/LanguageContext.js';
import './TemplateCard.css';

export default function TemplateCard({ template, selected, onSelect }) {
  const { t } = useTranslation();
  const { id, thumb, image, focus, credit } = template;

  return (
    <button type="button" className="card" aria-pressed={selected} onClick={onSelect}>
      <img
        className="card__image"
        src={thumb ?? image}
        style={{ objectPosition: focus }}
        alt=""
        loading="lazy"
        decoding="async"
      />
      <span className="card__shade" />
      <span className="card__tick" aria-hidden="true">
        <Check />
      </span>
      <span className="card__text">
        <span className="card__name">{t(`templates.${id}.name`)}</span>
        <span className="card__location">
          <MapPin aria-hidden="true" />
          {t(`templates.${id}.location`)}
        </span>
        <span className="card__source">
          {credit
            ? `${t('common.photo')}: ${credit.author} · ${credit.license}`
            : t('common.artwork')}
        </span>
      </span>
      {selected && <span className="visually-hidden">{t('selection.selected')}</span>}
    </button>
  );
}
