import React, { useState } from "react";
import { useNavigate, Navigate } from "react-router-dom";
import {
    Recycle,
    Lock,
    Mail,
    Eye,
    EyeOff,
    ShieldAlert,
    ArrowRight,
    Truck,
    Shield,
    User,
    Sparkles,
} from "lucide-react";

import { useAuth } from "../context/AuthContext";
import { DEMO_USERS } from "../utils/auth";
import "./Login.css";

function Login() {
    // --------------------------------------------------
    // ALL HOOKS MUST BE DECLARED AT TOP LEVEL UNCONDITIONALLY
    // --------------------------------------------------
    const navigate = useNavigate();
    const { currentUser, isAuthenticated, login } = useAuth();

    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [showPassword, setShowPassword] = useState(false);
    const [errorMessage, setErrorMessage] = useState(null);
    const [isSubmitting, setIsSubmitting] = useState(false);

    // --------------------------------------------------
    // FORM SUBMISSION HANDLERS
    // --------------------------------------------------
    const handleSubmit = async (e) => {
        e.preventDefault();
        setErrorMessage(null);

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

        const role = result.user.role;
        if (role === "admin") {
            navigate("/admin", { replace: true });
        } else if (role === "municipal") {
            navigate("/municipal", { replace: true });
        } else {
            navigate("/citizen", { replace: true });
        }
    };

    const handleDemoLogin = async (demoUser) => {
        setEmail(demoUser.email);
        setPassword(demoUser.password);
        setErrorMessage(null);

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
        }
    };

    // --------------------------------------------------
    // CONDITIONAL REDIRECT BELOW ALL HOOKS
    // --------------------------------------------------
    if (isAuthenticated && currentUser) {
        if (currentUser.role === "admin") {
            return <Navigate to="/admin" replace />;
        } else if (currentUser.role === "municipal") {
            return <Navigate to="/municipal" replace />;
        } else {
            return <Navigate to="/citizen" replace />;
        }
    }

    // --------------------------------------------------
    // RENDER LOGIN FORM
    // --------------------------------------------------
    return (
        <div className="login-page-wrapper">
            <div className="login-container">
                {/* BRAND HEADER */}
                <div className="login-brand-header">
                    <div className="brand-logo-icon">
                        <Recycle size={32} />
                    </div>
                    <h1>
                        CleanTrack <span>AI</span>
                    </h1>
                    <p className="brand-tagline">
                        Smart Waste Management & Clean City Platform
                    </p>
                </div>

                {/* LOGIN CARD */}
                <div className="login-card">
                    <div className="login-card-header">
                        <h2>Role-Based Account Sign In</h2>
                        <p>Select a demo role or enter your credentials to access your dashboard.</p>
                    </div>

                    {errorMessage && (
                        <div className="login-error-alert">
                            <ShieldAlert size={18} />
                            <span>{errorMessage}</span>
                        </div>
                    )}

                    <form onSubmit={handleSubmit} className="login-form">
                        <div className="form-group">
                            <label htmlFor="email">Email / Username</label>
                            <div className="input-with-icon">
                                <Mail size={18} className="input-icon" />
                                <input
                                    id="email"
                                    type="text"
                                    placeholder="e.g. citizen, municipal, admin or email"
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    required
                                />
                            </div>
                        </div>

                        <div className="form-group">
                            <label htmlFor="password">Password</label>
                            <div className="input-with-icon">
                                <Lock size={18} className="input-icon" />
                                <input
                                    id="password"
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
                                "Authenticating..."
                            ) : (
                                <>
                                    Log In to Dashboard <ArrowRight size={18} />
                                </>
                            )}
                        </button>
                    </form>

                    {/* DEMO ACCOUNTS SELECTOR */}
                    <div className="demo-accounts-section">
                        <div className="demo-section-title">
                            <Sparkles size={15} />
                            <span>ONE-CLICK DEMO LOGIN ACCOUNTS</span>
                        </div>

                        <div className="demo-buttons-grid">
                            {DEMO_USERS.map((demo) => {
                                let roleIcon = <User size={18} />;
                                let badgeColor = "citizen";

                                if (demo.role === "municipal") {
                                    roleIcon = <Truck size={18} />;
                                    badgeColor = "municipal";
                                } else if (demo.role === "admin") {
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
                                                <span className="role-tag">{demo.role.toUpperCase()}</span>
                                            </div>
                                        </div>
                                        <div className="demo-credentials-info">
                                            <code>{demo.email}</code>
                                        </div>
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}

export default Login;
