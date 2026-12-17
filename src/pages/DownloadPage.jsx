import { useEffect, useState } from 'react';
import { ArrowLeft, RotateCcw, TriangleAlert } from 'lucide-react';
import Button from '../components/Button.jsx';
import PhotoFrame from '../components/PhotoFrame.jsx';
import { useTranslation } from '../localization/LanguageContext.js';
import { createDownloadLink } from '../services/downloadLink.js';
import './DeliveryPages.css';

// Shows a QR code only once the backend has made a real link for this portrait
export default function DownloadPage({ result, onBack }) {
  const { t, language } = useTranslation();
  const [attempt, setAttempt] = useState(0);
  const [link, setLink] = useState({ status: result.jobId ? 'loading' : 'no-booth' });

  useEffect(() => {
    if (!result.jobId) return undefined;
    const controller = new AbortController();
    setLink({ status: 'loading' });
    // Deferred by a tick, so an effect React immediately repeats sends nothing
    const start = setTimeout(() => {
      createDownloadLink(result.jobId, language, controller.signal).then(
        (made) => {
          if (!controller.signal.aborted) setLink({ status: 'ready', ...made });
        },
        (error) => {
          if (!controller.signal.aborted) setLink({ status: error.code ?? 'failed' });
        },
      );
    }, 0);
    return () => {
      clearTimeout(start);
      controller.abort();
    };
  }, [result.jobId, language, attempt]);

  const { status } = link;

  return (
    <section className="screen delivery">
      <h1>{t(status === 'ready' ? 'download.title' : 'download.heading')}</h1>

      {status === 'ready' && (
        <>
          <img className="download__code" src={link.qr} alt={t('download.codeLabel')} />
          <p className="delivery__notice">
            {t('download.expires').replace('{minutes}', link.minutes)}
          </p>
        </>
      )}

      <PhotoFrame src={result.url} alt={t('result.title')} className="delivery__photo" />

      {result.isPlaceholder && <p className="delivery__sample">{t('result.note')}</p>}

      {status === 'loading' && (
        <p className="delivery__notice" role="status">
          <span className="delivery__spinner" aria-hidden="true" />
          {t('download.preparing')}
        </p>
      )}

      {['no-booth', 'not_configured', 'failed'].includes(status) && (
        <p className="delivery__notice" role="alert">
          <TriangleAlert strokeWidth={1.5} aria-hidden="true" />
          {t(`download.errors.${status}`)}
        </p>
      )}

      {status === 'failed' && (
        <Button wide icon={RotateCcw} onClick={() => setAttempt((count) => count + 1)}>
          {t('download.retry')}
        </Button>
      )}

      <Button wide variant="secondary" icon={ArrowLeft} onClick={onBack}>
        {t('nav.back')}
      </Button>
    </section>
  );
}
