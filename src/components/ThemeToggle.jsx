import React from "react";
import { Sun, Moon } from "lucide-react";
import { useTheme } from "../context/ThemeContext";
import "./ThemeToggle.css";

export default function ThemeToggle({ variant = "compact", className = "" }) {
    const { theme, toggleTheme, isDark } = useTheme();

    if (variant === "drawer" || variant === "full") {
        return (
            <div className={`theme-toggle-full-wrap ${className}`}>
                <span className="theme-toggle-label">Theme</span>
                <div className="theme-segmented-control" role="group" aria-label="Theme selection">
                    <button
                        type="button"
                        className={`theme-segment-btn ${!isDark ? "active" : ""}`}
                        onClick={() => !isDark || toggleTheme()}
                        aria-pressed={!isDark}
                    >
                        <Sun size={15} />
                        <span>Light</span>
                    </button>
                    <button
                        type="button"
                        className={`theme-segment-btn ${isDark ? "active" : ""}`}
                        onClick={() => isDark || toggleTheme()}
                        aria-pressed={isDark}
                    >
                        <Moon size={15} />
                        <span>Dark</span>
                    </button>
                </div>
            </div>
        );
    }

    // Default: compact desktop icon button
    return (
        <button
            type="button"
            className={`ct-theme-toggle-btn ${isDark ? "is-dark" : "is-light"} ${className}`}
            onClick={toggleTheme}
            title={isDark ? "Switch to Light Mode (☀️)" : "Switch to Dark Mode (🌙)"}
            aria-label={isDark ? "Switch to Light Mode" : "Switch to Dark Mode"}
        >
            <div className="theme-icon-slot">
                {isDark ? (
                    <Sun size={17} className="theme-icon sun-icon" />
                ) : (
                    <Moon size={17} className="theme-icon moon-icon" />
                )}
            </div>
            <span className="theme-text-preview">{isDark ? "Light" : "Dark"}</span>
        </button>
    );
}
