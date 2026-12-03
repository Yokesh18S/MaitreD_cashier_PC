import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SUPPORTED_LANGUAGES, translations } from '../utils/translations';

const STORAGE_KEY = 'app_language';

const NOTO_GOOGLE_FONTS_URL =
  'https://fonts.googleapis.com/css2?family=Noto+Sans:wght@400;600;700&family=Noto+Sans+Bengali:wght@400;600;700&family=Noto+Sans+Devanagari:wght@400;600;700&family=Noto+Sans+Kannada:wght@400;600;700&family=Noto+Sans+Malayalam:wght@400;600;700&family=Noto+Sans+Tamil:wght@400;600;700&family=Noto+Sans+Telugu:wght@400;600;700&display=swap';

const LanguageContext = createContext({
  language: 'en',
  setLanguage: async () => {},
  t: (k, fb) => fb || k,
  fontFamily: undefined,
  supportedLanguages: SUPPORTED_LANGUAGES,
});

export function LanguageProvider({ children }) {
  const [language, setLanguageState] = useState('en');

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const saved = await AsyncStorage.getItem(STORAGE_KEY);
        if (mounted && saved && translations[saved]) {
          setLanguageState(saved);
        }
      } catch (_) {}
    })();

    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const id = 'maitred-noto-fonts';
      if (!document.getElementById(id)) {
        const link = document.createElement('link');
        link.id = id;
        link.rel = 'stylesheet';
        link.href = NOTO_GOOGLE_FONTS_URL;
        document.head.appendChild(link);
      }
    }

    return () => {
      mounted = false;
    };
  }, []);

  const setLanguage = useCallback(async (langCode) => {
    const valid = translations[langCode] ? langCode : 'en';
    setLanguageState(valid);
    try {
      await AsyncStorage.setItem(STORAGE_KEY, valid);
    } catch (_) {}
  }, []);

  const t = useCallback(
    (key, fallback) => {
      const dict = translations[language] || translations.en;
      return dict[key] || translations.en[key] || fallback || key;
    },
    [language]
  );

  const langObj = SUPPORTED_LANGUAGES.find((l) => l.code === language) || SUPPORTED_LANGUAGES[0];
  const fontFamily =
    Platform.OS === 'web'
      ? `"${langObj.notoFont}", "Noto Sans", system-ui, -apple-system, sans-serif`
      : undefined;

  return (
    <LanguageContext.Provider
      value={{
        language,
        setLanguage,
        t,
        fontFamily,
        supportedLanguages: SUPPORTED_LANGUAGES,
      }}
    >
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  return useContext(LanguageContext);
}
