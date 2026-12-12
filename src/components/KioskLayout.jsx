import Header from './Header.jsx';
import LanguageSelector from './LanguageSelector.jsx';
import './KioskLayout.css';

export default function KioskLayout({ header = <Header />, children }) {
  return (
    <div className="kiosk" onContextMenu={(event) => event.preventDefault()}>
      {header}
      <main className="kiosk__content">{children}</main>
      <footer className="kiosk__footer">
        <LanguageSelector />
      </footer>
    </div>
  );
}
