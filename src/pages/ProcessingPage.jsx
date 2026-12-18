import { ArrowLeft, RotateCcw, TriangleAlert } from 'lucide-react';
import Button from '../components/Button.jsx';
import { Rangoli, Toran } from '../components/GujaratMotifs.jsx';
import StatusMessages from '../components/StatusMessages.jsx';
import { useTransformation } from '../hooks/useTransformation.js';
import { useTranslation } from '../localization/LanguageContext.js';
import './ProcessingPage.css';

export default function ProcessingPage({ template, photo, experience, people, onComplete, onBack }) {
  const { t } = useTranslation();
  const { error, retry } = useTransformation({ photo, templateId: template.id, experience, people, onComplete });

  return (
    <section className="screen processing">
      <Toran className="processing__toran" />

      <div className="processing__heading">
        <p>{t('camera.chosen')}</p>
        <h1>{t(`templates.${template.id}.name`)}</h1>
      </div>

      <div className={`processing__stage${error ? ' has-error' : ''}`}>
        <Rangoli className="processing__rangoli" />
        <div className="processing__frame">
          <div className="processing__photo">
            {/* A muted copy underneath; colour sweeps up over it and back */}
            <img className="processing__muted" src={photo.url} alt="" />
            <span className="processing__sweep">
              <img className="processing__reveal" src={photo.url} alt={t('photo.title')} />
            </span>
            <span className="processing__light" aria-hidden="true" />
          </div>
        </div>
      </div>

      {error ? (
        <div className="processing__error" role="alert">
          <TriangleAlert strokeWidth={1.25} aria-hidden="true" />
          <h2>{t('processing.errorTitle')}</h2>
          <p>{t(`processing.errors.${error}`)}</p>
          {/* Trying again cannot help once the visit has had its portrait */}
          {error !== 'used' && error !== 'noFace' && (
            <Button wide icon={RotateCcw} onClick={retry}>
              {t('processing.retry')}
            </Button>
          )}
          <Button wide variant="secondary" icon={ArrowLeft} onClick={onBack}>
            {t('processing.backToPhoto')}
          </Button>
        </div>
      ) : (
        <StatusMessages />
      )}
    </section>
  );
}
