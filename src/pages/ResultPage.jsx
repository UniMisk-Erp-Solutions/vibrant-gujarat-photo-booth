import { Check, Printer, QrCode } from 'lucide-react';
import Button from '../components/Button.jsx';
import PhotoFrame from '../components/PhotoFrame.jsx';
import { useTranslation } from '../localization/LanguageContext.js';
import './ResultPage.css';

export default function ResultPage({ result, onDownload, onPrint, onFinish }) {
  const { t } = useTranslation();
  const templateName = t(`templates.${result.templateId}.name`);

  return (
    <section className="screen result">
      <div className="result__heading">
        <h1>{t(result.isPlaceholder ? 'result.sampleTitle' : 'result.title')}</h1>
        <p>{templateName}</p>
      </div>

      <PhotoFrame src={result.url} alt={templateName} className="result__photo">
        {/* A single sweep of light as the photograph is revealed */}
        <span className="result__shine" aria-hidden="true" />
        {result.isPlaceholder && <span className="result__badge">{t('result.badge')}</span>}
      </PhotoFrame>

      <p className="result__note">{t(result.isPlaceholder ? 'result.note' : 'result.once')}</p>

      <div className="result__actions">
        <Button wide icon={QrCode} onClick={onDownload}>
          {t('result.download')}
        </Button>
        <Button wide variant="secondary" icon={Printer} onClick={onPrint}>
          {t('result.print')}
        </Button>
        <Button wide variant="secondary" icon={Check} onClick={onFinish}>
          {t('result.finish')}
        </Button>
      </div>
    </section>
  );
}
