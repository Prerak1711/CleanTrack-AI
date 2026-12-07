import React, { useState } from "react";
import { useNavigate, Navigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
    Recycle,
    ShieldAlert,
    User,
    Truck,
    Shield,
    CheckCircle2,
    Camera,
    MapPin,
    Award,
    BarChart3,
} from "lucide-react";

import { useAuth } from "../context/AuthContext";
import ThemeToggle from "../components/ThemeToggle";
import "./Login.css";

const PORTAL_FEATURES = {
    citizen: [
        { icon: Camera, text: "Report waste hotspots with AI classification & GPS tagging" },
        { icon: MapPin, text: "Track report collection and verification status live" },
        { icon: Award, text: "Earn Clean Points for verified neighborhood cleanups" },
    ],
    municipal: [
        { icon: Truck, text: "View assigned pickup queues sorted by AI severity" },
        { icon: MapPin, text: "Stream live fleet GPS and navigate to waste hotspots" },
        { icon: CheckCircle2, text: "Mark reports collected and verify field cleanups" },
    ],
    admin: [
        { icon: BarChart3, text: "Monitor city-wide cleanliness index and recurring hotspots" },
        { icon: Truck, text: "Supervise live municipal fleet vehicles on the map" },
        { icon: Shield, text: "Verify collected reports and audit municipal operations" },
    ],
};

function Login() {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const {
        currentUser,
        isAuthenticated,
        loginWithGoogle,
        authError,
        clearAuthError,
    } = useAuth();

    // Portal selector: "citizen" | "municipal" | "admin"
    const [portalTab, setPortalTab] = useState("citizen");
    const [errorMessage, setErrorMessage] = useState(null);
    const [isSubmitting, setIsSubmitting] = useState(false);

    const activeError = errorMessage || authError;

    const switchPortal = (portal) => {
        setPortalTab(portal);
        setErrorMessage(null);
        if (clearAuthError) clearAuthError();
    };

    // Handle Google Sign In across Citizen, Municipal Staff, and Admin portals
    const handleGoogleSignIn = async () => {
        setErrorMessage(null);
        if (clearAuthError) clearAuthError();
        setIsSubmitting(true);
        try {
            const result = await loginWithGoogle(portalTab);
            setIsSubmitting(false);

            if (result && result.success && result.user) {
                const role = result.user.role || portalTab;
                if (role === "admin") {
                    navigate("/admin", { replace: true });
                } else if (role === "municipal") {
                    navigate("/municipal", { replace: true });
                } else {
                    navigate("/citizen", { replace: true });
                }
            } else if (result && !result.success) {
                setErrorMessage(result.error);
            }
        } catch {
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

    const activeFeatures = PORTAL_FEATURES[portalTab] || PORTAL_FEATURES.citizen;

    return (
        <div className="login-page-wrapper">
            <div className="login-container">
                {/* TOP THEME TOGGLE BAR */}
                <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: "16px", width: "100%" }}>
                    <ThemeToggle variant="compact" />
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
                                <h2>{t("auth.citizenSignIn")}</h2>
                                <p>{t("auth.citizenSignInSubtitle")}</p>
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

                    {/* PORTAL HIGHLIGHTS */}
                    <div className="portal-highlights-box">
                        {activeFeatures.map((item) => {
                            const IconComponent = item.icon;
                            return (
                                <div key={item.text} className="portal-highlight-row">
                                    <span className={`portal-highlight-icon ${portalTab}`}>
                                        <IconComponent size={16} />
                                    </span>
                                    <span>{item.text}</span>
                                </div>
                            );
                        })}
                    </div>

                    {/* PRIMARY GOOGLE SIGN-IN ACTION */}
                    <div className="google-auth-section">
                        <button
                            type="button"
                            className={`google-sign-in-btn primary-google-btn ${portalTab}`}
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
                            <span>
                                {isSubmitting
                                    ? t("auth.authenticating")
                                    : t("auth.continueWithGoogle")}
                            </span>
                        </button>

                        <div className="staff-portal-notice">
                            <CheckCircle2 size={14} />
                            <span>
                                {portalTab === "admin"
                                    ? "Sign in with an authorized administrator Google account to access the Admin Dashboard."
                                    : portalTab === "municipal"
                                    ? "Sign in with an authorized municipal staff Google account to access Fleet & Collection operations."
                                    : "Sign in securely with your Google account to report waste and track Clean Points."}
                            </span>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}

export default Login;
