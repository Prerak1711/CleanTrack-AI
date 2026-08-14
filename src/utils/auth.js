// ==========================================================================
// CENTRALIZED AUTHENTICATION UTILITY
// CleanTrack AI Waste Management System
// ==========================================================================

const SESSION_KEY = "cleantrack_auth_session";

/**
 * Predefined Demo Accounts
 * Clearly labeled as DEMO ACCOUNTS for prototype purposes.
 */
export const DEMO_USERS = [
    {
        id: "citizen-001",
        name: "Prerak (Citizen)",
        email: "citizen@cleantrack.demo",
        password: "citizen123",
        role: "citizen",
        subtitle: "Public Citizen & Waste Reporter",
    },
    {
        id: "municipal-001",
        name: "Municipal Staff",
        email: "municipal@cleantrack.demo",
        password: "municipal123",
        role: "municipal",
        subtitle: "Operations, Driver & Fleet Collector",
    },
    {
        id: "admin-001",
        name: "Administrator",
        email: "admin@cleantrack.demo",
        password: "admin123",
        role: "admin",
        subtitle: "Municipal Verification & System Admin",
    },
];

/**
 * Authenticate user against demo credentials.
 * Supports email, role name, or username matching (e.g. "citizen", "citizen@cleantrack.demo").
 * @param {string} emailOrUser
 * @param {string} password
 * @returns {Object|null} user session data without password
 */
export function authenticateUser(emailOrUser, password) {
    if (!emailOrUser || !password) return null;

    const input = emailOrUser.trim().toLowerCase();

    const user = DEMO_USERS.find((u) => {
        const uEmail = u.email.toLowerCase();
        const uRole = u.role.toLowerCase();
        const uPrefix = uEmail.split("@")[0];

        const matchesIdentifier =
            input === uEmail ||
            input === uRole ||
            input === uPrefix ||
            input === u.id.toLowerCase();

        return matchesIdentifier && password === u.password;
    });

    if (!user) return null;

    // Return session object without plaintext password
    return {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        subtitle: user.subtitle,
        loginTime: new Date().toISOString(),
    };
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
