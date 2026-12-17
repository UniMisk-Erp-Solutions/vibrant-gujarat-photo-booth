import { useBooth } from '../hooks/useBoothStatus.js';
import { useTranslation } from '../localization/LanguageContext.js';
import Header from './Header.jsx';
import LanguageSelector from './LanguageSelector.jsx';
import './KioskLayout.css';

// Anything but real AI is said on every screen
const NOTICES = ['demo', 'offline', 'unavailable', 'unpaired'];

export default function KioskLayout({ header = <Header />, children }) {
  const booth = useBooth();
  const { t } = useTranslation();

  return (
    <div className="kiosk" onContextMenu={(event) => event.preventDefault()}>
      {header}
      <main className="kiosk__content">{children}</main>
      <footer className="kiosk__footer">
        {NOTICES.includes(booth) && (
          <p className="kiosk__mode" role="status">
            {t(`booth.${booth}`)}
          </p>
        )}
        <LanguageSelector />
      </footer>
    </div>
  );
}
