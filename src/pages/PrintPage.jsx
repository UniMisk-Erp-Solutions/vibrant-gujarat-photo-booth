import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, Printer } from 'lucide-react';
import Button from '../components/Button.jsx';
import { useTranslation } from '../localization/LanguageContext.js';
import { canPrint, printPage } from '../services/printService.js';
import './DeliveryPages.css';

export default function PrintPage({ result, onBack }) {
  const { t } = useTranslation();
  const [state, setState] = useState('idle'); // idle | preparing | opened | unavailable
  const [landscape, setLandscape] = useState(false);
  const sheetImage = useRef(null);
  const releaseRef = useRef(null);
  const leftRef = useRef(false);

  useEffect(() => {
    leftRef.current = false;
    return () => {
      leftRef.current = true;
      releaseRef.current?.();
    };
  }, []);

  const print = async () => {
    if (!canPrint()) {
      setState('unavailable');
      return;
    }
    setState('preparing');
    try {
      // The page must be fully drawn, or the printer gets a blank sheet
      await sheetImage.current.decode();
      if (leftRef.current) return;
      releaseRef.current?.();
      releaseRef.current = printPage();
      setState('opened');
    } catch {
      setState('unavailable');
    }
  };

  return (
    <section className="screen delivery">
      <h1>{t('print.title')}</h1>
      <p className="print__size">{t('print.size')}</p>

      {/* The sheet as it will print: 4 × 6 is exactly the portrait's 2:3 */}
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
        {t(`print.${state === 'idle' ? 'preview' : state}`)}
      </p>

      <Button wide icon={Printer} onClick={print} disabled={state === 'preparing'}>
        {t('print.button')}
      </Button>
      <Button wide variant="secondary" icon={ArrowLeft} onClick={onBack}>
        {t('nav.back')}
      </Button>

      {/* Only this reaches the paper */}
      {createPortal(
        <div className="print-sheet">
          <img ref={sheetImage} src={result.url} alt="" />
        </div>,
        document.body,
      )}
    </section>
  );
}
