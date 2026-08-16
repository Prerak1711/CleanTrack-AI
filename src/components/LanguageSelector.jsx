import React, { useState, useRef, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { Globe, Check, ChevronDown } from "lucide-react";
import { SUPPORTED_LANGUAGES, changeAppLanguage } from "../i18n";
import "./LanguageSelector.css";

export default function LanguageSelector({
    variant = "segmented", // "segmented" | "dropdown" | "mobile"
    className = "",
}) {
    const { i18n } = useTranslation();
    const currentLang = i18n.language || "en";
    const [isOpen, setIsOpen] = useState(false);
    const dropdownRef = useRef(null);

    // Close on click outside for dropdown variant
    useEffect(() => {
        const handleClickOutside = (event) => {
            if (
                dropdownRef.current &&
                !dropdownRef.current.contains(event.target)
            ) {
                setIsOpen(false);
            }
        };

        if (isOpen) {
            document.addEventListener("mousedown", handleClickOutside);
        }
        return () => {
            document.removeEventListener("mousedown", handleClickOutside);
        };
    }, [isOpen]);

    const handleSelect = (code) => {
        changeAppLanguage(code);
        setIsOpen(false);
    };

    if (variant === "segmented") {
        return (
            <div
                className={`lang-segmented-group ${className}`}
                role="group"
                aria-label="Language selector"
            >
                <Globe size={14} className="lang-icon" aria-hidden="true" />
                {SUPPORTED_LANGUAGES.map((lang) => {
                    const isActive = currentLang === lang.code;
                    return (
                        <button
                            key={lang.code}
                            type="button"
                            className={`lang-segment-btn ${
                                isActive ? "active" : ""
                            }`}
                            onClick={() => handleSelect(lang.code)}
                            title={lang.name}
                            aria-pressed={isActive}
                        >
                            {lang.code === "en" ? "EN" : lang.nativeName}
                        </button>
                    );
                })}
            </div>
        );
    }

    if (variant === "mobile") {
        return (
            <div className={`lang-mobile-wrapper ${className}`}>
                <div className="lang-mobile-label">
                    <Globe size={16} />
                    <span>Language / भाषा / ભાષા</span>
                </div>
                <div className="lang-mobile-buttons">
                    {SUPPORTED_LANGUAGES.map((lang) => {
                        const isActive = currentLang === lang.code;
                        return (
                            <button
                                key={lang.code}
                                type="button"
                                className={`lang-mobile-btn ${
                                    isActive ? "active" : ""
                                }`}
                                onClick={() => handleSelect(lang.code)}
                            >
                                <span className="lang-flag">{lang.flag}</span>
                                <span className="lang-native-name">
                                    {lang.nativeName}
                                </span>
                                {isActive && (
                                    <Check size={14} className="lang-check" />
                                )}
                            </button>
                        );
                    })}
                </div>
            </div>
        );
    }

    // Default dropdown variant
    const activeLangObj =
        SUPPORTED_LANGUAGES.find((l) => l.code === currentLang) ||
        SUPPORTED_LANGUAGES[0];

    return (
        <div
            className={`lang-dropdown-wrapper ${className}`}
            ref={dropdownRef}
        >
            <button
                type="button"
                className="lang-dropdown-trigger"
                onClick={() => setIsOpen(!isOpen)}
                aria-expanded={isOpen}
                aria-haspopup="listbox"
                aria-label="Select Language"
            >
                <Globe size={15} className="lang-icon" />
                <span className="lang-current-label">
                    {activeLangObj.nativeName}
                </span>
                <ChevronDown
                    size={13}
                    className={`lang-arrow ${isOpen ? "open" : ""}`}
                />
            </button>

            {isOpen && (
                <div className="lang-dropdown-menu" role="listbox">
                    {SUPPORTED_LANGUAGES.map((lang) => {
                        const isActive = currentLang === lang.code;
                        return (
                            <button
                                key={lang.code}
                                type="button"
                                className={`lang-dropdown-item ${
                                    isActive ? "active" : ""
                                }`}
                                onClick={() => handleSelect(lang.code)}
                                role="option"
                                aria-selected={isActive}
                            >
                                <span className="lang-flag">{lang.flag}</span>
                                <span className="lang-name">
                                    {lang.nativeName}
                                </span>
                                <span className="lang-subname">
                                    ({lang.name})
                                </span>
                                {isActive && (
                                    <Check
                                        size={14}
                                        className="lang-active-check"
                                    />
                                )}
                            </button>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
