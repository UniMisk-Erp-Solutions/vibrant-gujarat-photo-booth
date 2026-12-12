import { ArrowRight } from 'lucide-react';
import { useTranslation } from '../localization/LanguageContext.js';
import Button from './Button.jsx';
import PrivacyNotice from './PrivacyNotice.jsx';
import Viewfinder from './Viewfinder.jsx';
import './PhotoReview.css';

export default function PhotoReview({ photo, templateName, onContinue }) {
  const { t } = useTranslation();

  return (
    <section className="screen review">
      <div className="review__heading">
        <h1>{t('photo.title')}</h1>
        <p>{templateName}</p>
      </div>

      <div className="review__stage">
        {/* The whole frame is shown, exactly as it will be processed */}
        <img src={photo.url} alt={t('photo.title')} />
        <Viewfinder />
      </div>

      <p className="review__note">{t('photo.note')}</p>
      <PrivacyNotice>{t('privacy.consent')}</PrivacyNotice>

      <Button wide trailingIcon={ArrowRight} onClick={onContinue}>
        {t('photo.continue')}
      </Button>
    </section>
  );
}
