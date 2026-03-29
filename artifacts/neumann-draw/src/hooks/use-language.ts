import { useState, useCallback } from "react";

const STORAGE_KEY = "neumann_language";

export type Language = "en" | "es";

function getStoredLanguage(): Language {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === "en" || stored === "es") return stored;
  } catch {}
  return "en";
}

export function useLanguage() {
  const [language, setLanguageState] = useState<Language>(getStoredLanguage);

  const setLanguage = useCallback((lang: Language) => {
    try {
      localStorage.setItem(STORAGE_KEY, lang);
    } catch {}
    setLanguageState(lang);
  }, []);

  return { language, setLanguage };
}

export function getStoredLanguagePref(): Language {
  return getStoredLanguage();
}
