import { useEffect, useState } from 'react';
import { EVENT_CONFIG } from '../data/eventConfig.js';
import { useTranslation } from '../localization/LanguageContext.js';

const MESSAGES = ['preparing', 'exploring', 'creating', 'finishing', 'almost'];

// Steps through the messages and stays on the last one, however long the
// transformation takes. They describe the wait, not measured progress.
export default function StatusMessages() {
  const { t } = useTranslation();
  const [index, setIndex] = useState(0);
  const last = index === MESSAGES.length - 1;

  useEffect(() => {
    if (last) return undefined;
    const timer = setTimeout(() => setIndex(index + 1), EVENT_CONFIG.processing.messageIntervalMs);
    return () => clearTimeout(timer);
  }, [index, last]);

  return (
    <p className="processing__status" role="status">
      {/* The key restarts the fade on every message */}
      <span key={index}>{t(`processing.messages.${MESSAGES[index]}`)}</span>
    </p>
  );
}
