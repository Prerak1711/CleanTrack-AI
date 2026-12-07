// ==========================================================================
// CENTRALIZED AUTHENTICATION UTILITY & ROLE REGISTRY
// CleanTrack AI Waste Management System
// ==========================================================================

const SESSION_KEY = "cleantrack_auth_session";

/**
 * Trusted Staff & Admin Role Registry
 * Maps authorized staff email addresses to elevated roles (municipal / admin).
 * ALL user authentications (passwords) are strictly verified by Firebase Authentication.
 * NO passwords exist in source code, localStorage, or frontend bundles.
 */
export const BOOTSTRAPPED_ADMIN_EMAIL = "p4prerak@gmail.com";

export const TRUSTED_STAFF_ROLES = {
    "p4prerak@gmail.com": "admin",
    "admin@cleantrack.demo": "admin",
    "admin@cleantrack.ai": "admin",
    "municipal@cleantrack.demo": "municipal",
    "municipal@cleantrack.ai": "municipal",
    "driver@cleantrack.demo": "municipal",
    "driver@cleantrack.ai": "municipal",
};

/**
 * Predefined Staff Info (Metadata only — NO PASSWORDS)
 * Used purely for display hints or portal labels.
 */
export const DEMO_USERS = [
    {
        id: "citizen-001",
        name: "Citizen Account A",
        email: "citizen@cleantrack.demo",
        role: "citizen",
        subtitle: "Public Citizen & Waste Reporter (Primary)",
    },
    {
        id: "citizen-002",
        name: "Citizen Account B",
        email: "citizen-b@cleantrack.demo",
        role: "citizen",
        subtitle: "Public Citizen & Waste Reporter (Secondary)",
    },
    {
        id: "municipal-001",
        name: "Municipal Staff",
        email: "municipal@cleantrack.demo",
        role: "municipal",
        subtitle: "Operations, Driver & Fleet Collector",
    },
    {
        id: "admin-001",
        name: "Administrator",
        email: "admin@cleantrack.demo",
        role: "admin",
        subtitle: "Municipal Verification & System Admin",
    },
];

/**
 * Resolves trusted role for an authenticated Firebase user.
 * @param {Object} firebaseUser
 * @returns {string} "citizen" | "municipal" | "admin"
 */
export function resolveUserRole(firebaseUser) {
    if (!firebaseUser || !firebaseUser.email) return "citizen";
    const normalizedEmail = firebaseUser.email.trim().toLowerCase();

    if (firebaseUser.role) {
        return firebaseUser.role;
    }

    if (TRUSTED_STAFF_ROLES[normalizedEmail]) {
        return TRUSTED_STAFF_ROLES[normalizedEmail];
    }

    return "citizen";
}

/**
 * Get current session from localStorage
 */
export function getStoredSession() {
    try {
        const raw = localStorage.getItem(SESSION_KEY);
        if (!raw) return null;
        return JSON.parse(raw);
    } catch {
        return null;
    }
}

/**
 * Save active session to localStorage
 */
export function saveSession(sessionData) {
    try {
        localStorage.setItem(SESSION_KEY, JSON.stringify(sessionData));
    } catch (err) {
        console.error("Failed to save auth session:", err);
    }
}

/**
 * Clear active session from localStorage
 */
export function clearSession() {
    try {
        localStorage.removeItem(SESSION_KEY);
    } catch (err) {
        console.error("Failed to clear auth session:", err);
    }
}
