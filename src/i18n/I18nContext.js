import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  DEFAULT_LANGUAGE,
  SUPPORTED_LANGUAGES,
  VALID_LANGUAGE_IDS,
  translate,
} from './translations';
import { getLanguage, saveLanguage } from '../services/storage';

const I18nContext = createContext({
  language: DEFAULT_LANGUAGE,
  setLanguage: () => {},
  t: (key, params) => translate(DEFAULT_LANGUAGE, key, params),
  languages: SUPPORTED_LANGUAGES,
});

export function I18nProvider({ children }) {
  const [language, setLanguageState] = useState(DEFAULT_LANGUAGE);

  useEffect(() => {
    let active = true;
    getLanguage().then((storedLang) => {
      if (active && storedLang && VALID_LANGUAGE_IDS.includes(storedLang)) {
        setLanguageState(storedLang);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const setLanguage = useCallback((nextLang) => {
    const resolved = VALID_LANGUAGE_IDS.includes(nextLang)
      ? nextLang
      : DEFAULT_LANGUAGE;
    setLanguageState(resolved);
    saveLanguage(resolved);
  }, []);

  const t = useCallback(
    (key, params) => translate(language, key, params),
    [language]
  );

  const value = useMemo(
    () => ({
      language,
      setLanguage,
      t,
      languages: SUPPORTED_LANGUAGES,
    }),
    [language, setLanguage, t]
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  return useContext(I18nContext);
}
