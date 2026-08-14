import React, {
    createContext,
    useContext,
    useState,
    useEffect,
} from "react";

import {
    authenticateUser,
    getStoredSession,
    saveSession,
    clearSession,
} from "../utils/auth";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
    const [currentUser, setCurrentUser] = useState(null);
    const [isLoading, setIsLoading] = useState(true);

    /*
     * Restore an existing login session.
     *
     * IMPORTANT:
     * We do NOT automatically create a demo user here.
     * A new visitor must see the Login page first.
     */
    useEffect(() => {
        try {
            const session = getStoredSession();

            if (session) {
                setCurrentUser(session);
            } else {
                setCurrentUser(null);
            }
        } catch (error) {
            console.error(
                "Failed to restore authentication session:",
                error
            );

            clearSession();
            setCurrentUser(null);
        } finally {
            setIsLoading(false);
        }
    }, []);

    /*
     * Login
     */
    const login = async (email, password) => {
        setIsLoading(true);

        try {
            const sessionData = authenticateUser(email, password);

            if (!sessionData) {
                return {
                    success: false,
                    error:
                        "Invalid credentials. Please check your email/username and password.",
                };
            }

            // Store the authenticated session
            saveSession(sessionData);

            // Update application authentication state
            setCurrentUser(sessionData);

            return {
                success: true,
                user: sessionData,
            };
        } catch (error) {
            console.error("Authentication error:", error);

            return {
                success: false,
                error:
                    "Authentication failed. Please try again.",
            };
        } finally {
            setIsLoading(false);
        }
    };

    /*
     * Logout
     */
    const logout = () => {
        try {
            clearSession();
        } catch (error) {
            console.error(
                "Failed to clear authentication session:",
                error
            );
        }

        setCurrentUser(null);
    };

    /*
     * Check whether the current user has a specific role.
     *
     * Supports:
     * hasRole("citizen")
     * hasRole("admin")
     * hasRole(["admin", "municipal"])
     */
    const hasRole = (role) => {
        if (!currentUser) {
            return false;
        }

        if (Array.isArray(role)) {
            return role.includes(currentUser.role);
        }

        return currentUser.role === role;
    };

    /*
     * Authentication context value
     */
    const value = {
        currentUser,

        // User is authenticated only when a real session exists
        isAuthenticated: Boolean(currentUser),

        isLoading,

        login,
        logout,
        hasRole,
    };

    return (
        <AuthContext.Provider value={value}>
            {children}
        </AuthContext.Provider>
    );
}

/*
 * Hook for accessing authentication state
 */
export function useAuth() {
    const context = useContext(AuthContext);

    if (!context) {
        throw new Error(
            "useAuth must be used within an AuthProvider"
        );
    }

    return context;
}

export default AuthContext;