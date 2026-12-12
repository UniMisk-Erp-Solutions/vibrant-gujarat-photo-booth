import { useCallback, useEffect, useMemo, useState } from 'react';
import { LanguageContext } from './LanguageContext.js';
import { DEFAULT_LANGUAGE, LANGUAGES } from './languages.js';

const lookup = (messages, key) => key.split('.').reduce((node, part) => node?.[part], messages);

const messagesFor = (code) => LANGUAGES.find((item) => item.code === code).messages;

export default function LanguageProvider({ children }) {
  const [language, setLanguage] = useState(DEFAULT_LANGUAGE);

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  // Missing keys fall back to English, then to the key itself.
  const t = useCallback(
    (key) => lookup(messagesFor(language), key) ?? lookup(messagesFor(DEFAULT_LANGUAGE), key) ?? key,
    [language],
  );

  const value = useMemo(() => ({ language, setLanguage, t }), [language, t]);

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}
