import { ShieldCheck } from 'lucide-react';
import './PrivacyNotice.css';

// Tells the visitor that their photo goes to an outside AI provider
export default function PrivacyNotice({ children }) {
  return (
    <p className="privacy">
      <ShieldCheck aria-hidden="true" strokeWidth={1.5} />
      <span>{children}</span>
    </p>
  );
}
