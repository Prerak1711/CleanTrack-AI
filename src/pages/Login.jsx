import React, { useState } from "react";
import { useNavigate, Navigate } from "react-router-dom";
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
    Sparkles,
    UserPlus,
    LogIn,
} from "lucide-react";

import { useAuth } from "../context/AuthContext";
import { DEMO_USERS } from "../utils/auth";
import "./Login.css";

function Login() {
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

    // Form mode: false = login, true = registration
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
    const [showStaffSection, setShowStaffSection] = useState(false);

    const activeError = errorMessage || authError;

    const toggleMode = (mode) => {
        setIsRegistering(mode);
        setErrorMessage(null);
        if (clearAuthError) clearAuthError();
    };

    // Handle Login Submit
    const handleLoginSubmit = async (e) => {
        e.preventDefault();
        setErrorMessage(null);
        if (clearAuthError) clearAuthError();

        if (!email.trim() || !password) {
            setErrorMessage("Please enter both email and password.");
            return;
        }

        setIsSubmitting(true);
        const result = await login(email, password);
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

    // Handle Register Submit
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

    // Handle Google Sign In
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

    // Handle Staff & Demo Accounts (Admin / Municipal)
    const handleDemoLogin = async (demoUser) => {
        setEmail(demoUser.email);
        setPassword(demoUser.password);
        setErrorMessage(null);
        if (clearAuthError) clearAuthError();

        setIsSubmitting(true);
        const result = await login(demoUser.email, demoUser.password);
        setIsSubmitting(false);

        if (result.success) {
            if (demoUser.role === "admin") {
                navigate("/admin", { replace: true });
            } else if (demoUser.role === "municipal") {
                navigate("/municipal", { replace: true });
            } else {
                navigate("/citizen", { replace: true });
            }
        } else {
            setErrorMessage(result.error);
        }
    };

    // Redirect authenticated users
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
                {/* BRAND HEADER */}
                <div className="login-brand-header">
                    <div className="brand-logo-icon">
                        <Recycle size={34} />
                    </div>
                    <h1>
                        CleanTrack <span>AI</span>
                    </h1>
                    <p className="brand-tagline">
                        Smart Waste Management & Clean City Platform
                    </p>
                </div>

                {/* AUTH CARD */}
                <div className="login-card">
                    <div className="login-card-header">
                        <h2>{isRegistering ? "Create Citizen Account" : "Welcome Back"}</h2>
                        <p>
                            {isRegistering
                                ? "Register to report waste issues and earn civic points."
                                : "Log in to your citizen account to track reports and clean cities."}
                        </p>
                    </div>

                    {activeError && (
                        <div className="login-error-alert">
                            <ShieldAlert size={18} />
                            <span>{activeError}</span>
                        </div>
                    )}

                    {/* REGISTRATION FORM */}
                    {isRegistering ? (
                        <form onSubmit={handleRegisterSubmit} className="login-form">
                            <div className="form-group">
                                <label htmlFor="name">Name</label>
                                <div className="input-with-icon">
                                    <User size={18} className="input-icon" />
                                    <input
                                        id="name"
                                        type="text"
                                        placeholder="John Doe"
                                        value={name}
                                        onChange={(e) => setName(e.target.value)}
                                        required
                                    />
                                </div>
                            </div>

                            <div className="form-group">
                                <label htmlFor="reg-email">Email</label>
                                <div className="input-with-icon">
                                    <Mail size={18} className="input-icon" />
                                    <input
                                        id="reg-email"
                                        type="email"
                                        placeholder="name@example.com"
                                        value={email}
                                        onChange={(e) => setEmail(e.target.value)}
                                        required
                                    />
                                </div>
                            </div>

                            <div className="form-group">
                                <label htmlFor="reg-password">Password</label>
                                <div className="input-with-icon">
                                    <Lock size={18} className="input-icon" />
                                    <input
                                        id="reg-password"
                                        type={showPassword ? "text" : "password"}
                                        placeholder="At least 6 characters"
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
                                <label htmlFor="confirmPassword">Confirm Password</label>
                                <div className="input-with-icon">
                                    <Lock size={18} className="input-icon" />
                                    <input
                                        id="confirmPassword"
                                        type={showPassword ? "text" : "password"}
                                        placeholder="Re-enter your password"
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
                                    "Creating Account..."
                                ) : (
                                    <>
                                        Create Account <UserPlus size={18} />
                                    </>
                                )}
                            </button>

                            <div className="auth-mode-switch">
                                <button
                                    type="button"
                                    className="mode-toggle-btn"
                                    onClick={() => toggleMode(false)}
                                >
                                    Back to Login
                                </button>
                            </div>
                        </form>
                    ) : (
                        /* LOGIN FORM */
                        <form onSubmit={handleLoginSubmit} className="login-form">
                            <div className="form-group">
                                <label htmlFor="login-email">Email</label>
                                <div className="input-with-icon">
                                    <Mail size={18} className="input-icon" />
                                    <input
                                        id="login-email"
                                        type="text"
                                        placeholder="name@example.com"
                                        value={email}
                                        onChange={(e) => setEmail(e.target.value)}
                                        required
                                    />
                                </div>
                            </div>

                            <div className="form-group">
                                <label htmlFor="login-password">Password</label>
                                <div className="input-with-icon">
                                    <Lock size={18} className="input-icon" />
                                    <input
                                        id="login-password"
                                        type={showPassword ? "text" : "password"}
                                        placeholder="Enter your password"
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
                                    "Logging in..."
                                ) : (
                                    <>
                                        Login <LogIn size={18} />
                                    </>
                                )}
                            </button>

                            {/* DIVIDER */}
                            <div className="auth-divider">
                                <span>OR</span>
                            </div>

                            {/* GOOGLE SIGN IN BUTTON */}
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
                                Continue with Google
                            </button>

                            <div className="auth-mode-switch">
                                <button
                                    type="button"
                                    className="mode-toggle-btn"
                                    onClick={() => toggleMode(true)}
                                >
                                    Create Citizen Account
                                </button>
                            </div>
                        </form>
                    )}

                    {/* STAFF & MUNICIPAL DEMO LOGIN ACCORDION */}
                    <div className="staff-portal-section">
                        <button
                            type="button"
                            className="staff-portal-toggle"
                            onClick={() => setShowStaffSection(!showStaffSection)}
                        >
                            <Sparkles size={14} />
                            <span>Municipal Staff & Admin Sign In</span>
                            <span className="toggle-indicator">
                                {showStaffSection ? "▲" : "▼"}
                            </span>
                        </button>

                        {showStaffSection && (
                            <div className="demo-accounts-grid">
                                {DEMO_USERS.filter((u) => u.role !== "citizen").map((demo) => {
                                    let roleIcon = <Truck size={18} />;
                                    let badgeColor = "municipal";

                                    if (demo.role === "admin") {
                                        roleIcon = <Shield size={18} />;
                                        badgeColor = "admin";
                                    }

                                    return (
                                        <button
                                            key={demo.id}
                                            type="button"
                                            className={`demo-role-card ${badgeColor}`}
                                            onClick={() => handleDemoLogin(demo)}
                                        >
                                            <div className="demo-role-header">
                                                <div className="demo-icon-box">{roleIcon}</div>
                                                <div>
                                                    <strong>{demo.name}</strong>
                                                    <span className="role-tag">
                                                        {demo.role.toUpperCase()}
                                                    </span>
                                                </div>
                                            </div>
                                            <div className="demo-credentials-info">
                                                <code>{demo.email}</code>
                                            </div>
                                        </button>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}

export default Login;
