import React, { createContext, useContext, useEffect, useState } from "react";

const ThemeContext = createContext({
    theme: "light",
    toggleTheme: () => {},
    setTheme: () => {},
    isDark: false,
});

export function ThemeProvider({ children }) {
    const [theme, setThemeState] = useState(() => {
        try {
            const saved = localStorage.getItem("cleantrack_theme") || localStorage.getItem("theme");
            if (saved === "dark" || saved === "light") {
                return saved;
            }
            if (window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches) {
                return "dark";
            }
        } catch (e) {
            console.warn("Theme storage read notice:", e);
        }
        return "light";
    });

    useEffect(() => {
        const root = document.documentElement;
        if (theme === "dark") {
            root.classList.add("dark");
            root.setAttribute("data-theme", "dark");
            document.body.classList.add("dark");
            document.body.setAttribute("data-theme", "dark");
        } else {
            root.classList.remove("dark");
            root.setAttribute("data-theme", "light");
            document.body.classList.remove("dark");
            document.body.setAttribute("data-theme", "light");
        }

        try {
            localStorage.setItem("cleantrack_theme", theme);
            localStorage.setItem("theme", theme);
        } catch (e) {
            console.warn("Theme storage save notice:", e);
        }
    }, [theme]);

    // Listen to OS preference changes if no manual preference has been set
    useEffect(() => {
        const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
        const handleChange = (e) => {
            const saved = localStorage.getItem("cleantrack_theme");
            if (!saved) {
                setThemeState(e.matches ? "dark" : "light");
            }
        };

        if (mediaQuery.addEventListener) {
            mediaQuery.addEventListener("change", handleChange);
            return () => mediaQuery.removeEventListener("change", handleChange);
        }
    }, []);

    const toggleTheme = () => {
        setThemeState((prev) => (prev === "dark" ? "light" : "dark"));
    };

    const setTheme = (newTheme) => {
        if (newTheme === "dark" || newTheme === "light") {
            setThemeState(newTheme);
        }
    };

    const value = {
        theme,
        toggleTheme,
        setTheme,
        isDark: theme === "dark",
    };

    return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
    const context = useContext(ThemeContext);
    if (!context) {
        throw new Error("useTheme must be used within a ThemeProvider");
    }
    return context;
}
