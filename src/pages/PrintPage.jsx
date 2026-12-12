import { useState } from 'react';
import { ArrowLeft, Printer } from 'lucide-react';
import Button from '../components/Button.jsx';
import { useTranslation } from '../localization/LanguageContext.js';
import './DeliveryPages.css';

// Preparation only: no printer is connected and nothing is sent anywhere.
export default function PrintPage({ result, onBack }) {
  const { t } = useTranslation();
  const [requested, setRequested] = useState(false);
  const [landscape, setLandscape] = useState(false);

  return (
    <section className="screen delivery">
      <h1>{t('print.title')}</h1>
      <p className="print__size">{t('print.size')}</p>

      {/* A 4 × 6 sheet, turned to suit the photo. The whole photo is kept. */}
      <div className="print__stage">
        <div className={`print__paper${landscape ? ' is-landscape' : ''}`}>
          <img
            src={result.url}
            alt={t('result.title')}
            onLoad={({ target }) => setLandscape(target.naturalWidth > target.naturalHeight)}
          />
        </div>
      </div>

      <p className="delivery__notice" role="status">
        {requested ? t('print.unavailable') : t('print.preview')}
      </p>

      <Button wide icon={Printer} onClick={() => setRequested(true)}>
        {t('print.button')}
      </Button>
      <Button wide variant="secondary" icon={ArrowLeft} onClick={onBack}>
        {t('nav.back')}
      </Button>
    </section>
  );
}
