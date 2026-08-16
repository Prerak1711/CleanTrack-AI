import i18n from "i18next";
import { initReactI18next } from "react-i18next";

import en from "./locales/en.json";
import hi from "./locales/hi.json";
import gu from "./locales/gu.json";

export const LANGUAGE_STORAGE_KEY = "cleantrack_language";

export const SUPPORTED_LANGUAGES = [
    { code: "en", name: "English", nativeName: "English", flag: "🇬🇧" },
    { code: "hi", name: "Hindi", nativeName: "हिन्दी", flag: "🇮🇳" },
    { code: "gu", name: "Gujarati", nativeName: "ગુજરાતી", flag: "🇮🇳" },
];

/**
 * Get initial language from localStorage or fallback to English
 */
export function getSavedLanguage() {
    try {
        const saved = localStorage.getItem(LANGUAGE_STORAGE_KEY);
        if (saved && ["en", "hi", "gu"].includes(saved)) {
            return saved;
        }
    } catch (e) {
        console.warn("Could not read saved language:", e);
    }
    return "en";
}

const initialLanguage = getSavedLanguage();

i18n
    .use(initReactI18next)
    .init({
        resources: {
            en: { translation: en },
            hi: { translation: hi },
            gu: { translation: gu },
        },
        lng: initialLanguage,
        fallbackLng: "en",
        interpolation: {
            escapeValue: false, // React already safe from XSS
        },
        react: {
            useSuspense: false,
        },
    });

// Set document html lang
if (typeof document !== "undefined") {
    document.documentElement.lang = initialLanguage;
}

/**
 * Change application language and persist choice
 * @param {string} lng "en" | "hi" | "gu"
 */
export function changeAppLanguage(lng) {
    if (!["en", "hi", "gu"].includes(lng)) return;
    try {
        localStorage.setItem(LANGUAGE_STORAGE_KEY, lng);
    } catch (e) {
        console.warn("Could not save language preference:", e);
    }

    if (typeof document !== "undefined") {
        document.documentElement.lang = lng;
    }

    i18n.changeLanguage(lng);

    // Dispatch global event for non-react listeners or assistant
    try {
        window.dispatchEvent(
            new CustomEvent("cleantrack_language_changed", {
                detail: { language: lng },
            })
        );
    } catch (e) {
        // ignore
    }
}

/**
 * Locale-aware date formatter
 */
export function formatLocalizedDate(dateInput, lang = i18n.language) {
    if (!dateInput) return "";
    try {
        const date = new Date(dateInput);
        if (isNaN(date.getTime())) return String(dateInput);

        const localeMap = {
            en: "en-IN",
            hi: "hi-IN",
            gu: "gu-IN",
        };

        return date.toLocaleDateString(localeMap[lang] || "en-IN", {
            day: "numeric",
            month: "short",
            year: "numeric",
        });
    } catch {
        return String(dateInput);
    }
}

/**
 * Locale-aware date + time formatter
 */
export function formatLocalizedDateTime(dateInput, lang = i18n.language) {
    if (!dateInput) return "";
    try {
        const date = new Date(dateInput);
        if (isNaN(date.getTime())) return String(dateInput);

        const localeMap = {
            en: "en-IN",
            hi: "hi-IN",
            gu: "gu-IN",
        };

        return date.toLocaleString(localeMap[lang] || "en-IN", {
            day: "numeric",
            month: "short",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
        });
    } catch {
        return String(dateInput);
    }
}

export default i18n;
