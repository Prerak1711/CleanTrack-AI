import React, {
    createContext,
    useContext,
    useState,
    useEffect,
} from "react";

import {
    auth,
    googleProvider,
    signInWithEmailAndPassword,
    createUserWithEmailAndPassword,
    signInWithPopup,
    onAuthStateChanged,
    signOut,
    updateProfile,
} from "../services/firebase";

import {
    authenticateUser,
    getStoredSession,
    saveSession,
    clearSession,
} from "../utils/auth";

const AuthContext = createContext(null);

/**
 * Converts raw Firebase error objects/codes into friendly, user-facing error messages.
 */
function formatFirebaseError(error) {
    if (!error) return "An error occurred during authentication.";
    const code = error.code || "";
    switch (code) {
        case "auth/invalid-credential":
            return "Invalid email or password. Please check your credentials and try again.";
        case "auth/user-not-found":
            return "No account found with this email address.";
        case "auth/wrong-password":
            return "Incorrect password. Please try again.";
        case "auth/email-already-in-use":
            return "An account with this email address already exists. Please log in instead.";
        case "auth/weak-password":
            return "Password should be at least 6 characters long.";
        case "auth/invalid-email":
            return "Please enter a valid email address.";
        case "auth/popup-closed-by-user":
            return "Google sign-in popup was closed before completing authentication.";
        case "auth/popup-blocked":
            return "Google sign-in popup was blocked by your browser. Please allow popups for this site.";
        case "auth/network-request-failed":
            return "Network connection error. Please check your internet connection and try again.";
        case "auth/too-many-requests":
            return "Too many failed attempts. Please wait a moment and try again.";
        default:
            return error.message || "Authentication failed. Please try again.";
    }
}

export function AuthProvider({ children }) {
    const [currentUser, setCurrentUser] = useState(null);
    const [isLoading, setIsLoading] = useState(true);

    /*
     * Listen to Firebase authentication state for Citizens.
     * Restores persistent session on page refresh.
     */
    useEffect(() => {
        const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
            if (firebaseUser) {
                // Firebase-authenticated user -> treat strictly as Citizen
                const citizenSession = {
                    id: firebaseUser.uid,
                    name:
                        firebaseUser.displayName ||
                        firebaseUser.email?.split("@")[0] ||
                        firebaseUser.email ||
                        "Citizen",
                    email: firebaseUser.email,
                    role: "citizen",
                    provider: "firebase",
                    loginTime: new Date().toISOString(),
                };
                setCurrentUser(citizenSession);
            } else {
                // Check if an existing Admin or Municipal local session exists
                const storedSession = getStoredSession();
                if (
                    storedSession &&
                    (storedSession.role === "admin" ||
                        storedSession.role === "municipal")
                ) {
                    setCurrentUser(storedSession);
                } else {
                    if (storedSession) {
                        clearSession();
                    }
                    setCurrentUser(null);
                }
            }
            setIsLoading(false);
        });

        return () => unsubscribe();
    }, []);

    /*
     * Login Function
     * Handles both Admin/Municipal (existing local demo authentication) and Citizen (Firebase).
     */
    const login = async (email, password) => {
        setIsLoading(true);
        try {
            // 1. Check if input matches Admin or Municipal credentials
            const demoUser = authenticateUser(email, password);
            if (
                demoUser &&
                (demoUser.role === "admin" || demoUser.role === "municipal")
            ) {
                saveSession(demoUser);
                setCurrentUser(demoUser);
                return { success: true, user: demoUser };
            }

            // 2. Otherwise authenticate Citizen via Firebase Email/Password
            const userCredential = await signInWithEmailAndPassword(
                auth,
                email.trim(),
                password
            );
            const firebaseUser = userCredential.user;

            const citizenSession = {
                id: firebaseUser.uid,
                name:
                    firebaseUser.displayName ||
                    firebaseUser.email?.split("@")[0] ||
                    firebaseUser.email ||
                    "Citizen",
                email: firebaseUser.email,
                role: "citizen",
                provider: "firebase",
                loginTime: new Date().toISOString(),
            };

            setCurrentUser(citizenSession);
            return { success: true, user: citizenSession };
        } catch (error) {
            console.error("Login Error:", error);
            return {
                success: false,
                error: formatFirebaseError(error),
            };
        } finally {
            setIsLoading(false);
        }
    };

    /*
     * Register Citizen Function
     * Flexible signature supporting register(email, password, name) or register(name, email, password)
     */
    const register = async (arg1, arg2, arg3) => {
        let name = "";
        let email = "";
        let password = "";

        if (typeof arg1 === "string" && arg1.includes("@")) {
            email = arg1;
            password = arg2;
            name = arg3 || "";
        } else {
            name = arg1 || "";
            email = arg2;
            password = arg3;
        }

        setIsLoading(true);
        try {
            const userCredential = await createUserWithEmailAndPassword(
                auth,
                email.trim(),
                password
            );
            const firebaseUser = userCredential.user;

            if (name && name.trim()) {
                await updateProfile(firebaseUser, {
                    displayName: name.trim(),
                });
            }

            const citizenSession = {
                id: firebaseUser.uid,
                name:
                    name.trim() ||
                    firebaseUser.displayName ||
                    firebaseUser.email?.split("@")[0] ||
                    firebaseUser.email ||
                    "Citizen",
                email: firebaseUser.email,
                role: "citizen",
                provider: "firebase",
                loginTime: new Date().toISOString(),
            };

            setCurrentUser(citizenSession);
            return { success: true, user: citizenSession };
        } catch (error) {
            console.error("Registration Error:", error);
            return {
                success: false,
                error: formatFirebaseError(error),
            };
        } finally {
            setIsLoading(false);
        }
    };

    /*
     * Google Sign-In Function for Citizens
     */
    const loginWithGoogle = async () => {
        setIsLoading(true);
        try {
            const result = await signInWithPopup(auth, googleProvider);
            const firebaseUser = result.user;

            const citizenSession = {
                id: firebaseUser.uid,
                name:
                    firebaseUser.displayName ||
                    firebaseUser.email?.split("@")[0] ||
                    firebaseUser.email ||
                    "Citizen",
                email: firebaseUser.email,
                role: "citizen",
                provider: "firebase",
                loginTime: new Date().toISOString(),
            };

            setCurrentUser(citizenSession);
            return { success: true, user: citizenSession };
        } catch (error) {
            console.error("Google Sign-In Error:", error);
            return {
                success: false,
                error: formatFirebaseError(error),
            };
        } finally {
            setIsLoading(false);
        }
    };

    /*
     * Logout Function
     * Signs out Firebase for Citizens and clears local storage for Admin/Municipal.
     */
    const logout = async () => {
        try {
            await signOut(auth);
        } catch (err) {
            console.error("Firebase SignOut Error:", err);
        }
        clearSession();
        setCurrentUser(null);
    };

    /*
     * Role Check Helper
     */
    const hasRole = (role) => {
        if (!currentUser) return false;
        if (Array.isArray(role)) return role.includes(currentUser.role);
        return currentUser.role === role;
    };

    const value = {
        currentUser,
        isAuthenticated: Boolean(currentUser),
        isLoading,
        login,
        loginWithEmail: login,
        register,
        registerWithEmail: register,
        loginWithGoogle,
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

export default AuthContext;