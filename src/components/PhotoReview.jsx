import { ArrowRight, RotateCcw } from 'lucide-react';
import { useBooth } from '../hooks/useBoothStatus.js';
import { useTranslation } from '../localization/LanguageContext.js';
import Button from './Button.jsx';
import PrivacyNotice from './PrivacyNotice.jsx';
import Viewfinder from './Viewfinder.jsx';
import './PhotoReview.css';

export default function PhotoReview({ photo, templateName, onRetake, onContinue }) {
  const { t } = useTranslation();
  const demo = useBooth() === 'demo';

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
      <PrivacyNotice>{t(demo ? 'privacy.demo' : 'privacy.consent')}</PrivacyNotice>

      <Button wide trailingIcon={ArrowRight} onClick={onContinue}>
        {t('photo.continue')}
      </Button>
      <Button className="review__retake" wide variant="secondary" icon={RotateCcw} onClick={onRetake}>
        {t('photo.retake')}
      </Button>
    </section>
  );
}
