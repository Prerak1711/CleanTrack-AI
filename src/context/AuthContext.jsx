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
    signInWithRedirect,
    getRedirectResult,
    onAuthStateChanged,
    signOut,
    updateProfile,
} from "../services/firebase";

import {
    resolveUserRole,
    TRUSTED_STAFF_ROLES,
    getStoredSession,
    saveSession,
    clearSession,
} from "../utils/auth";

const AuthContext = createContext(null);

/**
 * Creates standardized CleanTrack session object from Firebase User.
 */
function createSessionObject(firebaseUser, provider = "google", explicitRole = null) {
    if (!firebaseUser) return null;
    const role = explicitRole || resolveUserRole(firebaseUser);
    const userId = firebaseUser.uid || firebaseUser.id || firebaseUser.email;
    return {
        id: userId,
        uid: userId,
        name: firebaseUser.displayName || firebaseUser.name || firebaseUser.email,
        email: firebaseUser.email,
        role: role,
        provider: provider,
        loginTime: new Date().toISOString(),
    };
}

/**
 * Converts raw Firebase error objects/codes into friendly, user-facing error messages.
 */
function formatFirebaseError(error) {
    if (!error) return "An error occurred during authentication.";
    const code = error.code || "";
    switch (code) {
        case "auth/unauthorized-role":
            return error.message || "Access denied. You do not have permission for this portal.";
        case "auth/unauthorized-domain":
            return "This domain is not authorized for Google Sign-In. Please check your Firebase Console settings.";
        case "auth/popup-blocked":
            return "Google sign-in popup was blocked by your browser. Please allow popups for this site.";
        case "auth/popup-closed-by-user":
            return "Google sign-in popup was closed before completing authentication.";
        case "auth/network-request-failed":
            return "Network connection error. Please check your internet connection and try again.";
        case "auth/operation-not-allowed":
            return "Sign-in method is not enabled in Firebase Console. Please enable it under Authentication -> Sign-in method.";
        case "auth/account-exists-with-different-credential":
            return "An account already exists with the same email address using a different sign-in method.";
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
        case "auth/too-many-requests":
            return "Too many failed attempts. Please wait a moment and try again.";
        case "auth/internal-error":
            return "A temporary database connection error occurred. Please try again.";
        default: {
            const rawMsg = error.message || "";
            if (rawMsg.includes("database connection is closing") || rawMsg.includes("IndexedDB")) {
                return "Browser database connection was resetting. Please tap sign in again.";
            }
            return rawMsg || "Authentication failed. Please try again.";
        }
    }
}

export function AuthProvider({ children }) {
    const [currentUser, setCurrentUser] = useState(null);
    const [isLoading, setIsLoading] = useState(true);
    const [authError, setAuthError] = useState(null);

    /*
     * Listen to Firebase authentication state & redirect results.
     * Keeps isLoading = true until getRedirectResult and initial onAuthStateChanged settle,
     * preventing race conditions and premature redirection.
     */
    useEffect(() => {
        let isMounted = true;

        async function initAuth() {
            let redirectUser = null;
            try {
                const result = await getRedirectResult(auth);
                if (result && result.user && isMounted) {
                    redirectUser = result.user;
                }
            } catch (error) {
                console.error("Firebase Auth Error (getRedirectResult):", error);
                if (error && error.code) {
                    console.error("Firebase Error Code:", error.code);
                    console.error("Firebase Error Message:", error.message);
                }
                if (isMounted) {
                    setAuthError(formatFirebaseError(error));
                }
            }

            const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
                if (!isMounted) return;

                const activeUser = firebaseUser || redirectUser;

                if (activeUser) {
                    const providerId = activeUser.providerData?.[0]?.providerId;
                    const provider = providerId === "google.com" ? "google" : "firebase";
                    const session = createSessionObject(activeUser, provider);
                    setCurrentUser(session);
                    saveSession(session);
                } else {
                    const storedSession = getStoredSession();
                    if (storedSession) {
                        setCurrentUser(storedSession);
                    } else {
                        setCurrentUser(null);
                    }
                }
                setIsLoading(false);
            });

            return unsubscribe;
        }

        let unsubFn = null;
        initAuth().then((unsub) => {
            if (unsub) unsubFn = unsub;
        });

        return () => {
            isMounted = false;
            if (unsubFn) unsubFn();
        };
    }, []);

    /*
     * Login Function
     * Authenticates via Firebase Authentication and verifies trusted roles for Admin & Municipal.
     * @param {string} email
     * @param {string} password
     * @param {string|null} requiredRole - Optional portal constraint ("citizen", "municipal", "admin")
     */
    const login = async (email, password, requiredRole = null) => {
        setIsLoading(true);
        setAuthError(null);
        const trimmedEmail = email.trim().toLowerCase();

        try {
            let userCredential;
            try {
                userCredential = await signInWithEmailAndPassword(
                    auth,
                    trimmedEmail,
                    password
                );
            } catch (signInErr) {
                // Auto-provision pre-created staff/admin demo accounts in Firebase Auth on first login if needed
                if (
                    (signInErr.code === "auth/user-not-found" ||
                        signInErr.code === "auth/invalid-credential") &&
                    TRUSTED_STAFF_ROLES[trimmedEmail]
                ) {
                    try {
                        userCredential = await createUserWithEmailAndPassword(
                            auth,
                            trimmedEmail,
                            password
                        );
                    } catch (createErr) {
                        throw signInErr;
                    }
                } else {
                    throw signInErr;
                }
            }

            const firebaseUser = userCredential.user;
            const role = resolveUserRole(firebaseUser);

            // Enforce role authorization if login was initiated from a portal with requiredRole
            if (requiredRole && role !== requiredRole) {
                await signOut(auth);
                const roleTitle =
                    requiredRole === "admin"
                        ? "System Administrator"
                        : requiredRole === "municipal"
                        ? "Municipal Staff"
                        : "Citizen";
                throw {
                    code: "auth/unauthorized-role",
                    message: `Access denied. This account does not have ${roleTitle} permissions.`,
                };
            }

            const session = createSessionObject(firebaseUser, "firebase", role);
            if (role === "admin" || role === "municipal") {
                saveSession(session);
            }

            setCurrentUser(session);
            return { success: true, user: session };
        } catch (error) {
            console.error("Firebase Auth Error (login):", error);
            if (error && error.code) {
                console.error("Firebase Error Code:", error.code);
                console.error("Firebase Error Message:", error.message);
            }
            const formattedError = formatFirebaseError(error);
            setAuthError(formattedError);
            return {
                success: false,
                error: formattedError,
            };
        } finally {
            setIsLoading(false);
        }
    };

    /*
     * Register Citizen Function
     * Strictly creates Citizen accounts via Firebase Authentication.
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
        setAuthError(null);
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

            const citizenSession = createSessionObject(firebaseUser, "firebase", "citizen");
            if (name && name.trim()) {
                citizenSession.name = name.trim();
            }

            setCurrentUser(citizenSession);
            return { success: true, user: citizenSession };
        } catch (error) {
            console.error("Firebase Auth Error (register):", error);
            if (error && error.code) {
                console.error("Firebase Error Code:", error.code);
                console.error("Firebase Error Message:", error.message);
            }
            const formattedError = formatFirebaseError(error);
            setAuthError(formattedError);
            return {
                success: false,
                error: formattedError,
            };
        } finally {
            setIsLoading(false);
        }
    };

    /*
     * Google Sign-In Function for Citizens
     * Supports brand new Google users and existing Google users as Citizens.
     * Attempts popup authentication first (supported on all modern mobile & desktop browsers)
     * and falls back to redirect authentication if popups are explicitly blocked.
     */
    const loginWithGoogle = async () => {
        setIsLoading(true);
        setAuthError(null);

        try {
            try {
                const result = await signInWithPopup(auth, googleProvider);
                if (result && result.user) {
                    const firebaseUser = result.user;
                    const citizenSession = createSessionObject(firebaseUser, "google", "citizen");
                    setCurrentUser(citizenSession);
                    saveSession(citizenSession);
                    setIsLoading(false);
                    return { success: true, user: citizenSession };
                }
            } catch (popupError) {
                console.warn("Popup error:", popupError?.code, popupError?.message);
                if (
                    popupError?.code === "auth/popup-blocked" ||
                    popupError?.code === "auth/popup-closed-by-user" ||
                    popupError?.code === "auth/cancelled-popup-request"
                ) {
                    console.warn("Popup blocked or closed, falling back to signInWithRedirect...");
                    await signInWithRedirect(auth, googleProvider);
                    return { success: true };
                }
                throw popupError;
            }
        } catch (error) {
            console.error("Firebase Auth Error (loginWithGoogle):", error);
            if (error && error.code) {
                console.error("Firebase Error Code:", error.code);
                console.error("Firebase Error Message:", error.message);
            }
            setIsLoading(false);
            const formattedError = formatFirebaseError(error);
            setAuthError(formattedError);
            return {
                success: false,
                error: formattedError,
            };
        }
    };

    /*
     * Logout Function
     * Signs out Firebase for all users and clears local storage.
     */
    const logout = async () => {
        setAuthError(null);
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

    const clearAuthError = () => setAuthError(null);

    const value = {
        currentUser,
        isAuthenticated: Boolean(currentUser),
        isLoading,
        authError,
        clearAuthError,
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