import { ArrowRight } from 'lucide-react';
import Button from '../components/Button.jsx';
import PrivacyNotice from '../components/PrivacyNotice.jsx';
import Viewfinder from '../components/Viewfinder.jsx';
import { useTranslation } from '../localization/LanguageContext.js';
import './TemplatePreviewPage.css';

export default function TemplatePreviewPage({ template, onUse }) {
  const { t } = useTranslation();
  const { id, image, focus, credit } = template;

  return (
    <section className="screen preview">
      <figure className="preview__stage">
        <img src={image} style={{ objectPosition: focus }} alt={t(`templates.${id}.name`)} />
        <Viewfinder />
        <p className="preview__badge">{t('preview.badge')}</p>
        <figcaption>
          {credit
            ? `${t('common.photo')}: ${credit.author} · ${credit.license}`
            : t('common.artwork')}
        </figcaption>
      </figure>

      <div className="preview__details">
        <h1>{t(`templates.${id}.name`)}</h1>
        <p className="preview__description">{t(`templates.${id}.description`)}</p>
        <p className="preview__note">{t('preview.note')}</p>
        <PrivacyNotice>{t('privacy.preview')}</PrivacyNotice>
      </div>

      <Button wide trailingIcon={ArrowRight} onClick={onUse}>
        {t('preview.use')}
      </Button>
    </section>
  );
}
