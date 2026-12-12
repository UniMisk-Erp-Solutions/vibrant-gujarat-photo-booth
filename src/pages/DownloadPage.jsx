import { ArrowLeft } from 'lucide-react';
import Button from '../components/Button.jsx';
import PhotoFrame from '../components/PhotoFrame.jsx';
import Viewfinder from '../components/Viewfinder.jsx';
import { useTranslation } from '../localization/LanguageContext.js';
import './DeliveryPages.css';

// Placeholder. A real QR code belongs here only once the backend returns an
// HTTPS address for the photo; until then nothing resembling a code is drawn.
export default function DownloadPage({ result, onBack }) {
  const { t } = useTranslation();

  return (
    <section className="screen delivery">
      <h1>{t('download.title')}</h1>

      <div className="download__qr">
        <Viewfinder />
        <p>{t('download.placeholder')}</p>
      </div>

      <PhotoFrame src={result.url} alt={t('result.title')} />

      <p className="delivery__notice">{t('download.unavailable')}</p>

      <Button wide variant="secondary" icon={ArrowLeft} onClick={onBack}>
        {t('nav.back')}
      </Button>
    </section>
  );
}
