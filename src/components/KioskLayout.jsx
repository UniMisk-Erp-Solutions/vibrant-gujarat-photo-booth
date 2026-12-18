import Header from './Header.jsx';
import LanguageSelector from './LanguageSelector.jsx';
import './KioskLayout.css';

// The language is chosen once, on the home page, so only that page shows the selector
export default function KioskLayout({ header = <Header />, showLanguage = false, children }) {
  return (
    <div className="kiosk" onContextMenu={(event) => event.preventDefault()}>
      {header}
      <main className="kiosk__content">{children}</main>
      <footer className="kiosk__footer">
        {showLanguage && <LanguageSelector />}
      </footer>
    </div>
  );
}
