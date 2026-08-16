import React, { useState } from "react";
import { useNavigate, Navigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
    Recycle,
    Lock,
    Mail,
    Eye,
    EyeOff,
    ShieldAlert,
    User,
    Truck,
    Shield,
    UserPlus,
    LogIn,
    CheckCircle2,
} from "lucide-react";

import { useAuth } from "../context/AuthContext";
import LanguageSelector from "../components/LanguageSelector";
import "./Login.css";

function Login() {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const {
        currentUser,
        isAuthenticated,
        login,
        register,
        loginWithGoogle,
        authError,
        clearAuthError,
    } = useAuth();

    // Portal selector: "citizen" | "municipal" | "admin"
    const [portalTab, setPortalTab] = useState("citizen");

    // Form mode for Citizen: false = login, true = registration
    const [isRegistering, setIsRegistering] = useState(false);

    // Input state
    const [name, setName] = useState("");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");

    // UI state
    const [showPassword, setShowPassword] = useState(false);
    const [errorMessage, setErrorMessage] = useState(null);
    const [isSubmitting, setIsSubmitting] = useState(false);

    const activeError = errorMessage || authError;

    const switchPortal = (portal) => {
        setPortalTab(portal);
        setIsRegistering(false);
        setErrorMessage(null);
        setName("");
        setEmail("");
        setPassword("");
        setConfirmPassword("");
        if (clearAuthError) clearAuthError();
    };

    const toggleMode = (mode) => {
        setIsRegistering(mode);
        setErrorMessage(null);
        if (clearAuthError) clearAuthError();
    };

    // Handle Login Submit for any portal
    const handleLoginSubmit = async (e) => {
        e.preventDefault();
        setErrorMessage(null);
        if (clearAuthError) clearAuthError();

        if (!email.trim() || !password) {
            setErrorMessage("Please enter both email and password.");
            return;
        }

        setIsSubmitting(true);
        const result = await login(email, password, portalTab);
        setIsSubmitting(false);

        if (!result.success) {
            setErrorMessage(result.error);
            return;
        }

        const role = result.user?.role || "citizen";
        if (role === "admin") {
            navigate("/admin", { replace: true });
        } else if (role === "municipal") {
            navigate("/municipal", { replace: true });
        } else {
            navigate("/citizen", { replace: true });
        }
    };

    // Handle Register Submit (Citizen ONLY)
    const handleRegisterSubmit = async (e) => {
        e.preventDefault();
        setErrorMessage(null);
        if (clearAuthError) clearAuthError();

        if (!name.trim()) {
            setErrorMessage("Please enter your name.");
            return;
        }
        if (!email.trim() || !password) {
            setErrorMessage("Please fill in all required fields.");
            return;
        }
        if (password.length < 6) {
            setErrorMessage("Password must be at least 6 characters long.");
            return;
        }
        if (password !== confirmPassword) {
            setErrorMessage("Passwords do not match.");
            return;
        }

        setIsSubmitting(true);
        const result = await register(email, password, name);
        setIsSubmitting(false);

        if (!result.success) {
            setErrorMessage(result.error);
            return;
        }

        navigate("/citizen", { replace: true });
    };

    // Handle Google Sign In (Citizen ONLY)
    const handleGoogleSignIn = async () => {
        setErrorMessage(null);
        if (clearAuthError) clearAuthError();
        setIsSubmitting(true);
        try {
            const result = await loginWithGoogle();
            setIsSubmitting(false);

            if (result && result.success && result.user) {
                navigate("/citizen", { replace: true });
            } else if (result && !result.success) {
                setErrorMessage(result.error);
            }
        } catch (err) {
            console.error("Google Sign In Handler Error:", err);
            setIsSubmitting(false);
            setErrorMessage("Google Sign-In failed. Please try again.");
        }
    };

    // Redirect authenticated users immediately to their authorized dashboard
    if (isAuthenticated && currentUser) {
        if (currentUser.role === "admin") {
            return <Navigate to="/admin" replace />;
        } else if (currentUser.role === "municipal") {
            return <Navigate to="/municipal" replace />;
        } else {
            return <Navigate to="/citizen" replace />;
        }
    }

    return (
        <div className="login-page-wrapper">
            <div className="login-container">
                {/* TOP LANGUAGE SELECTOR BAR */}
                <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: "16px", width: "100%" }}>
                    <LanguageSelector variant="segmented" />
                </div>

                {/* BRAND HEADER */}
                <div className="login-brand-header">
                    <div className="brand-logo-icon">
                        <Recycle size={34} />
                    </div>
                    <h1>
                        {t("common.appName")} <span>AI</span>
                    </h1>
                    <p className="brand-tagline">
                        {t("common.appTagline")}
                    </p>
                </div>

                {/* AUTH CARD */}
                <div className="login-card">
                    {/* USER TYPE SELECTION TABS */}
                    <div className="portal-tabs-nav">
                        <button
                            type="button"
                            className={`portal-tab-btn ${portalTab === "citizen" ? "active citizen" : ""}`}
                            onClick={() => switchPortal("citizen")}
                        >
                            <User size={15} />
                            <span>{t("auth.citizenPortal")}</span>
                        </button>

                        <button
                            type="button"
                            className={`portal-tab-btn ${portalTab === "municipal" ? "active municipal" : ""}`}
                            onClick={() => switchPortal("municipal")}
                        >
                            <Truck size={15} />
                            <span>{t("auth.municipalPortal")}</span>
                        </button>

                        <button
                            type="button"
                            className={`portal-tab-btn ${portalTab === "admin" ? "active admin" : ""}`}
                            onClick={() => switchPortal("admin")}
                        >
                            <Shield size={15} />
                            <span>{t("auth.adminPortal")}</span>
                        </button>
                    </div>

                    {/* PORTAL HEADER */}
                    <div className="login-card-header">
                        {portalTab === "citizen" && (
                            <>
                                <h2>{isRegistering ? t("auth.citizenSignUp") : t("auth.citizenSignIn")}</h2>
                                <p>
                                    {isRegistering
                                        ? t("auth.citizenSignUpSubtitle")
                                        : t("auth.citizenSignInSubtitle")}
                                </p>
                            </>
                        )}

                        {portalTab === "municipal" && (
                            <>
                                <h2>{t("auth.municipalSignIn")}</h2>
                                <p>{t("auth.municipalSubtitle")}</p>
                            </>
                        )}

                        {portalTab === "admin" && (
                            <>
                                <h2>{t("auth.adminSignIn")}</h2>
                                <p>{t("auth.adminSubtitle")}</p>
                            </>
                        )}
                    </div>

                    {/* ERROR ALERT BANNER */}
                    {activeError && (
                        <div className="login-error-alert">
                            <ShieldAlert size={18} />
                            <span>{activeError}</span>
                        </div>
                    )}

                    {/* CITIZEN REGISTRATION FORM */}
                    {portalTab === "citizen" && isRegistering ? (
                        <form onSubmit={handleRegisterSubmit} className="login-form">
                            <div className="form-group">
                                <label htmlFor="name">{t("auth.fullName")}</label>
                                <div className="input-with-icon">
                                    <User size={18} className="input-icon" />
                                    <input
                                        id="name"
                                        type="text"
                                        placeholder={t("auth.fullNamePlaceholder")}
                                        value={name}
                                        onChange={(e) => setName(e.target.value)}
                                        required
                                    />
                                </div>
                            </div>

                            <div className="form-group">
                                <label htmlFor="reg-email">{t("auth.email")}</label>
                                <div className="input-with-icon">
                                    <Mail size={18} className="input-icon" />
                                    <input
                                        id="reg-email"
                                        type="email"
                                        placeholder={t("auth.emailPlaceholder")}
                                        value={email}
                                        onChange={(e) => setEmail(e.target.value)}
                                        required
                                    />
                                </div>
                            </div>

                            <div className="form-group">
                                <label htmlFor="reg-password">{t("auth.password")}</label>
                                <div className="input-with-icon">
                                    <Lock size={18} className="input-icon" />
                                    <input
                                        id="reg-password"
                                        type={showPassword ? "text" : "password"}
                                        placeholder={t("auth.passwordPlaceholder")}
                                        value={password}
                                        onChange={(e) => setPassword(e.target.value)}
                                        required
                                    />
                                    <button
                                        type="button"
                                        className="password-toggle-btn"
                                        onClick={() => setShowPassword(!showPassword)}
                                        tabIndex="-1"
                                    >
                                        {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                                    </button>
                                </div>
                            </div>

                            <div className="form-group">
                                <label htmlFor="confirmPassword">{t("auth.confirmPassword")}</label>
                                <div className="input-with-icon">
                                    <Lock size={18} className="input-icon" />
                                    <input
                                        id="confirmPassword"
                                        type={showPassword ? "text" : "password"}
                                        placeholder={t("auth.confirmPasswordPlaceholder")}
                                        value={confirmPassword}
                                        onChange={(e) => setConfirmPassword(e.target.value)}
                                        required
                                    />
                                </div>
                            </div>

                            <button
                                type="submit"
                                className="login-submit-btn"
                                disabled={isSubmitting}
                            >
                                {isSubmitting ? (
                                    t("auth.authenticating")
                                ) : (
                                    <>
                                        {t("auth.createAccountButton")} <UserPlus size={18} />
                                    </>
                                )}
                            </button>

                            <div className="auth-mode-switch">
                                <button
                                    type="button"
                                    className="mode-toggle-btn"
                                    onClick={() => toggleMode(false)}
                                >
                                    {t("auth.haveAccount")}
                                </button>
                            </div>
                        </form>
                    ) : (
                        /* PORTAL LOGIN FORM (Citizen / Municipal / Admin) */
                        <form onSubmit={handleLoginSubmit} className="login-form">
                            <div className="form-group">
                                <label htmlFor="login-email">
                                    {t("auth.email")}
                                </label>
                                <div className="input-with-icon">
                                    <Mail size={18} className="input-icon" />
                                    <input
                                        id="login-email"
                                        type="email"
                                        placeholder={
                                            portalTab === "admin"
                                                ? "admin@cleantrack.demo"
                                                : portalTab === "municipal"
                                                ? "municipal@cleantrack.demo"
                                                : t("auth.emailPlaceholder")
                                        }
                                        value={email}
                                        onChange={(e) => setEmail(e.target.value)}
                                        required
                                    />
                                </div>
                            </div>

                            <div className="form-group">
                                <label htmlFor="login-password">{t("auth.password")}</label>
                                <div className="input-with-icon">
                                    <Lock size={18} className="input-icon" />
                                    <input
                                        id="login-password"
                                        type={showPassword ? "text" : "password"}
                                        placeholder={t("auth.passwordPlaceholder")}
                                        value={password}
                                        onChange={(e) => setPassword(e.target.value)}
                                        required
                                    />
                                    <button
                                        type="button"
                                        className="password-toggle-btn"
                                        onClick={() => setShowPassword(!showPassword)}
                                        tabIndex="-1"
                                    >
                                        {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                                    </button>
                                </div>
                            </div>

                            <button
                                type="submit"
                                className="login-submit-btn"
                                disabled={isSubmitting}
                            >
                                {isSubmitting ? (
                                    t("auth.authenticating")
                                ) : (
                                    <>
                                        {portalTab === "admin"
                                            ? t("auth.loginButtonAdmin")
                                            : portalTab === "municipal"
                                            ? t("auth.loginButtonMunicipal")
                                            : t("auth.loginButtonCitizen")}{" "}
                                        <LogIn size={18} />
                                    </>
                                )}
                            </button>

                            {/* CITIZEN-ONLY GOOGLE SIGN IN & REGISTRATION */}
                            {portalTab === "citizen" && (
                                <>
                                    <div className="auth-divider">
                                        <span>{t("common.or")}</span>
                                    </div>

                                    <button
                                        type="button"
                                        className="google-sign-in-btn"
                                        onClick={handleGoogleSignIn}
                                        disabled={isSubmitting}
                                    >
                                        <svg
                                            className="google-icon"
                                            viewBox="0 0 24 24"
                                            width="20"
                                            height="20"
                                        >
                                            <path
                                                fill="#4285F4"
                                                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                                            />
                                            <path
                                                fill="#34A853"
                                                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                                            />
                                            <path
                                                fill="#FBBC05"
                                                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                                            />
                                            <path
                                                fill="#EA4335"
                                                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                                            />
                                        </svg>
                                        {t("auth.continueWithGoogle")}
                                    </button>

                                    <div className="auth-mode-switch">
                                        <button
                                            type="button"
                                            className="mode-toggle-btn"
                                            onClick={() => toggleMode(true)}
                                        >
                                            {t("auth.needAccount")}
                                        </button>
                                    </div>
                                </>
                            )}

                            {/* STAFF PORTAL NOTICE */}
                            {portalTab !== "citizen" && (
                                <div className="staff-portal-notice">
                                    <CheckCircle2 size={14} />
                                    <span>
                                        {portalTab === "admin"
                                            ? t("auth.staffNoticeAdmin")
                                            : t("auth.staffNoticeMunicipal")}
                                    </span>
                                </div>
                            )}
                        </form>
                    )}
                </div>
            </div>
        </div>
    );
}

export default Login;
