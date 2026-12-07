import React, {
    createContext,
    useContext,
    useState,
    useEffect,
} from "react";

import {
    auth,
    googleProvider,
    signInWithPopup,
    onAuthStateChanged,
    signOut,
} from "../services/firebase";
import { syncUserProfileInFirestore } from "../services/firestoreService";

import {
    BOOTSTRAPPED_ADMIN_EMAIL,
    resolveUserRole,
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
            return "Google sign-in popup was blocked by your browser. Please allow popups for this site and try again.";
        case "auth/popup-closed-by-user":
        case "auth/cancelled-popup-request":
            return "Google sign-in popup was closed before completing authentication.";
        case "auth/network-request-failed":
            return "Network connection error. Please check your internet connection and try again.";
        case "auth/operation-not-allowed":
            return "This sign-in method is not enabled. Please sign in with Google.";
        case "auth/account-exists-with-different-credential":
            return "An account already exists with the same email address using a different sign-in method.";
        case "auth/too-many-requests":
            return "Too many attempts. Please wait a moment and try again.";
        case "auth/internal-error":
            return "A temporary authentication error occurred. Please try again.";
        default: {
            const rawMsg = error.message || "";
            if (rawMsg.includes("api-key-not-valid")) {
                return "Firebase API key is invalid or not configured. Please check your Firebase setup.";
            }
            if (rawMsg.includes("database connection is closing") || rawMsg.includes("IndexedDB")) {
                return "Browser database connection was resetting. Please tap sign in again.";
            }
            return rawMsg || "Authentication failed. Please try again.";
        }
    }
}

function getRoleTitle(role) {
    if (role === "admin") return "System Administrator";
    if (role === "municipal") return "Municipal Staff";
    return "Citizen";
}

export function AuthProvider({ children }) {
    const [currentUser, setCurrentUser] = useState(null);
    const [isLoading, setIsLoading] = useState(true);
    const [authError, setAuthError] = useState(null);

    /*
     * Listen to Firebase authentication state changes.
     */
    useEffect(() => {
        let isMounted = true;

        const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
            if (!isMounted) return;

            if (firebaseUser) {
                const email = String(firebaseUser.email || "").trim().toLowerCase();
                const stored = getStoredSession();
                const isSameUserStored =
                    stored &&
                    (stored.uid === firebaseUser.uid ||
                        stored.email?.toLowerCase() === email);

                let resolvedRole;
                if (email === BOOTSTRAPPED_ADMIN_EMAIL && isSameUserStored && stored.role) {
                    resolvedRole = stored.role;
                } else {
                    const firestoreRole = await syncUserProfileInFirestore(
                        firebaseUser,
                        isSameUserStored ? stored.role : null
                    );
                    resolvedRole = firestoreRole || resolveUserRole(firebaseUser);
                }

                if (!isMounted) return;
                const session = createSessionObject(firebaseUser, "google", resolvedRole);
                setCurrentUser(session);
                saveSession(session);
            } else {
                clearSession();
                setCurrentUser(null);
            }

            if (isMounted) {
                setIsLoading(false);
            }
        });

        return () => {
            isMounted = false;
            unsubscribe();
        };
    }, []);

    /*
     * Google Sign-In Function (Popup-based for Citizen, Municipal Staff, and Admin portals)
     */
    const loginWithGoogle = async (requestedPortal = "citizen") => {
        setIsLoading(true);
        setAuthError(null);

        try {
            const result = await signInWithPopup(auth, googleProvider);
            if (!result?.user) {
                setIsLoading(false);
                return { success: false, error: "Google Sign-In did not return a user account." };
            }

            const firebaseUser = result.user;
            const normalizedEmail = String(firebaseUser.email || "").trim().toLowerCase();
            const isBootstrappedAdmin = normalizedEmail === BOOTSTRAPPED_ADMIN_EMAIL;

            const syncedRole = await syncUserProfileInFirestore(firebaseUser, requestedPortal);
            const assignedRole = syncedRole || resolveUserRole(firebaseUser);

            // Bootstrapped admin can access Citizen, Municipal Staff, or Admin portals cleanly
            const effectiveRole = isBootstrappedAdmin
                ? requestedPortal
                : assignedRole;

            // Enforce role checks for non-bootstrapped accounts on elevated portals
            if (!isBootstrappedAdmin && requestedPortal !== "citizen") {
                const canEnterMunicipal =
                    requestedPortal === "municipal" &&
                    (assignedRole === "municipal" || assignedRole === "admin");
                const canEnterAdmin =
                    requestedPortal === "admin" && assignedRole === "admin";
                if (!canEnterMunicipal && !canEnterAdmin) {
                    clearSession();
                    await signOut(auth);
                    setCurrentUser(null);
                    setIsLoading(false);
                    const msg = `Access denied. ${firebaseUser.email} does not have ${getRoleTitle(requestedPortal)} permissions.`;
                    setAuthError(msg);
                    return { success: false, error: msg };
                }
            }

            const session = createSessionObject(firebaseUser, "google", effectiveRole);
            saveSession(session);
            setCurrentUser(session);
            setIsLoading(false);
            return { success: true, user: session };
        } catch (error) {
            if (
                error?.code !== "auth/popup-closed-by-user" &&
                error?.code !== "auth/cancelled-popup-request"
            ) {
                console.warn("Firebase Google Sign-In notice:", error?.code || error?.message);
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
     */
    const logout = async () => {
        setAuthError(null);
        clearSession();
        setCurrentUser(null);
        try {
            await signOut(auth);
        } catch (err) {
            console.warn("Firebase SignOut notice:", err);
        }
    };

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