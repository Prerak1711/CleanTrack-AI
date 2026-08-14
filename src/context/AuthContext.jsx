import React, { createContext, useContext, useState, useEffect } from "react";
import {
    authenticateUser,
    getStoredSession,
    saveSession,
    clearSession,
    DEMO_USERS,
} from "../utils/auth";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
    const [currentUser, setCurrentUser] = useState(null);
    const [isLoading, setIsLoading] = useState(true);

    // Restore active session or auto-initialize default Citizen session
    useEffect(() => {
        let session = getStoredSession();
        if (!session) {
            session = {
                id: DEMO_USERS[0].id,
                name: DEMO_USERS[0].name,
                email: DEMO_USERS[0].email,
                role: DEMO_USERS[0].role,
                subtitle: DEMO_USERS[0].subtitle,
                loginTime: new Date().toISOString(),
            };
            saveSession(session);
        }
        setCurrentUser(session);
        setIsLoading(false);
    }, []);

    // Login action
    const login = async (email, password) => {
        setIsLoading(true);
        try {
            const sessionData = authenticateUser(email, password);
            if (!sessionData) {
                setIsLoading(false);
                return { success: false, error: "Invalid credentials. Try demo email or username." };
            }

            saveSession(sessionData);
            setCurrentUser(sessionData);
            setIsLoading(false);
            return { success: true, user: sessionData };
        } catch (err) {
            setIsLoading(false);
            return { success: false, error: "Authentication failed. Please try again." };
        }
    };

    // Logout action
    const logout = () => {
        clearSession();
        setCurrentUser(null);
    };

    // Check if user has a specific role
    const hasRole = (role) => {
        if (!currentUser) return false;
        if (Array.isArray(role)) {
            return role.includes(currentUser.role);
        }
        return currentUser.role === role;
    };

    const value = {
        currentUser,
        isAuthenticated: !!currentUser,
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

export function useAuth() {
    const context = useContext(AuthContext);
    if (!context) {
        throw new Error("useAuth must be used within an AuthProvider");
    }
    return context;
}
