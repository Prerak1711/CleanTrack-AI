import React from "react";
import {
    BrowserRouter,
    Routes,
    Route,
    Navigate,
    useNavigate,
} from "react-router-dom";

import { AuthProvider, useAuth } from "./context/AuthContext";
import { ThemeProvider } from "./context/ThemeContext";
import ProtectedRoute from "./components/ProtectedRoute";

import Login from "./pages/Login";
import Home from "./pages/home";
import ReportWaste from "./pages/ReportWaste";
import DriverDashboard from "./pages/DriverDashboard";
import AdminDashboard from "./pages/AdminDashboard";
import MyReports from "./pages/MyReports";


// ============================================================
// ERROR BOUNDARY
// ============================================================

class ErrorBoundary extends React.Component {
    constructor(props) {
        super(props);

        this.state = {
            hasError: false,
            error: null,
        };
    }

    static getDerivedStateFromError(error) {
        return {
            hasError: true,
            error,
        };
    }

    componentDidCatch(error, errorInfo) {
        console.error(
            "Uncaught CleanTrack Error:",
            error,
            errorInfo
        );
    }

    render() {
        if (this.state.hasError) {
            return (
                <div
                    style={{
                        minHeight: "100vh",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        padding: "40px 20px",
                        background: "#f8fafc",
                        fontFamily: "system-ui, sans-serif",
                    }}
                >
                    <div
                        style={{
                            width: "100%",
                            maxWidth: "600px",
                            padding: "40px 20px",
                            textAlign: "center",
                            background: "#ffffff",
                            borderRadius: "16px",
                            boxShadow:
                                "0 10px 30px rgba(0,0,0,0.1)",
                            border:
                                "1px solid #fee2e2",
                        }}
                    >
                        <h2
                            style={{
                                color: "#dc2626",
                                marginBottom: "12px",
                                fontSize: "22px",
                            }}
                        >
                            ⚠️ CleanTrack AI Application Error
                        </h2>

                        <p
                            style={{
                                color: "#475569",
                                fontSize: "14px",
                                marginBottom: "24px",
                                lineHeight: "1.5",
                            }}
                        >
                            {this.state.error?.message ||
                                "An unexpected error occurred while loading this page."}
                        </p>

                        <div
                            style={{
                                display: "flex",
                                gap: "12px",
                                justifyContent: "center",
                                flexWrap: "wrap",
                            }}
                        >
                            <button
                                onClick={() => {
                                    window.location.href =
                                        "/login";
                                }}
                                style={{
                                    padding: "10px 20px",
                                    background: "#0284c7",
                                    color: "#fff",
                                    border: "none",
                                    borderRadius: "8px",
                                    fontWeight: "bold",
                                    cursor: "pointer",
                                }}
                            >
                                Go to Login
                            </button>

                            <button
                                onClick={() => {
                                    localStorage.clear();
                                    window.location.href =
                                        "/login";
                                }}
                                style={{
                                    padding: "10px 20px",
                                    background: "#16a34a",
                                    color: "#fff",
                                    border: "none",
                                    borderRadius: "8px",
                                    fontWeight: "bold",
                                    cursor: "pointer",
                                }}
                            >
                                Reset & Login
                            </button>
                        </div>
                    </div>
                </div>
            );
        }

        return this.props.children;
    }
}


// ============================================================
// ROLE REDIRECTION
// ============================================================

function getDashboardPath(user) {
    if (!user) {
        return "/login";
    }

    switch (user.role) {
        case "admin":
            return "/admin";

        case "municipal":
            return "/municipal";

        case "citizen":
            return "/citizen";

        default:
            return "/login";
    }
}


// ============================================================
// ROOT REDIRECT
// ============================================================

function RootRedirect() {
    const {
        currentUser,
        isAuthenticated,
        isLoading,
    } = useAuth();

    if (isLoading) {
        return (
            <div
                style={{
                    minHeight: "100vh",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    background: "#f8fafc",
                    fontFamily: "system-ui, sans-serif",
                }}
            >
                <div
                    style={{
                        textAlign: "center",
                    }}
                >
                    <div
                        style={{
                            fontSize: "26px",
                            fontWeight: "800",
                            color: "#16a34a",
                        }}
                    >
                        CleanTrack AI
                    </div>

                    <p
                        style={{
                            fontSize: "13px",
                            color: "#64748b",
                            marginTop: "8px",
                        }}
                    >
                        Checking authentication...
                    </p>
                </div>
            </div>
        );
    }

    // ========================================================
    // NOT LOGGED IN
    // ========================================================

    if (!isAuthenticated || !currentUser) {
        return (
            <Navigate
                to="/login"
                replace
            />
        );
    }

    // ========================================================
    // LOGGED IN → ROLE DASHBOARD
    // ========================================================

    return (
        <Navigate
            to={getDashboardPath(currentUser)}
            replace
        />
    );
}


// ============================================================
// LOGIN REDIRECT
// ============================================================
//
// If someone is already logged in and manually visits:
//
// /login
//
// don't show the login page again.
// Send them to their dashboard.
//

function LoginRoute() {
    const {
        currentUser,
        isAuthenticated,
        isLoading,
    } = useAuth();

    if (isLoading) {
        return (
            <div
                style={{
                    minHeight: "100vh",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontFamily: "system-ui, sans-serif",
                }}
            >
                <div
                    style={{
                        textAlign: "center",
                    }}
                >
                    <div
                        style={{
                            fontSize: "24px",
                            fontWeight: "800",
                            color: "#16a34a",
                        }}
                    >
                        CleanTrack AI
                    </div>

                    <p
                        style={{
                            color: "#64748b",
                            fontSize: "13px",
                        }}
                    >
                        Loading...
                    </p>
                </div>
            </div>
        );
    }

    // Already logged in
    if (isAuthenticated && currentUser) {
        return (
            <Navigate
                to={getDashboardPath(currentUser)}
                replace
            />
        );
    }

    // Not logged in
    return <Login />;
}


// ============================================================
// CITIZEN HOME
// ============================================================

function CitizenHomeWrapper() {
    const navigate = useNavigate();

    return (
        <Home
            onReportWaste={() =>
                navigate("/report-waste")
            }
            onMyReports={() =>
                navigate("/my-reports")
            }
        />
    );
}


// ============================================================
// REPORT WASTE
// ============================================================

function ReportWasteWrapper() {
    const navigate = useNavigate();

    return (
        <ReportWaste
            onBack={() =>
                navigate("/citizen")
            }
        />
    );
}


// ============================================================
// MY REPORTS
// ============================================================

function MyReportsWrapper() {
    const navigate = useNavigate();

    return (
        <MyReports
            onBack={() =>
                navigate("/citizen")
            }
        />
    );
}


// ============================================================
// MUNICIPAL DASHBOARD
// ============================================================

function MunicipalWrapper() {
    const navigate = useNavigate();

    return (
        <DriverDashboard
            onBack={() => {
                if (window.history.length > 2) {
                    navigate(-1);
                } else {
                    window.scrollTo({ top: 0, behavior: "smooth" });
                }
            }}
        />
    );
}


// ============================================================
// ADMIN DASHBOARD
// ============================================================

function AdminWrapper() {
    const navigate = useNavigate();

    return (
        <AdminDashboard
            onBack={() => {
                if (window.history.length > 2) {
                    navigate(-1);
                } else {
                    window.scrollTo({ top: 0, behavior: "smooth" });
                }
            }}
        />
    );
}


// ============================================================
// APPLICATION ROUTES
// ============================================================

function AppRoutes() {
    return (
        <Routes>

            {/* ==================================================
                ROOT
            ================================================== */}

            <Route
                path="/"
                element={<RootRedirect />}
            />


            {/* ==================================================
                LOGIN
            ================================================== */}

            <Route
                path="/login"
                element={<LoginRoute />}
            />


            {/* ==================================================
                CITIZEN
            ================================================== */}

            <Route
                path="/citizen"
                element={
                    <ProtectedRoute
                        allowedRoles={[
                            "citizen",
                        ]}
                    >
                        <CitizenHomeWrapper />
                    </ProtectedRoute>
                }
            />


            <Route
                path="/report-waste"
                element={
                    <ProtectedRoute
                        allowedRoles={[
                            "citizen",
                        ]}
                    >
                        <ReportWasteWrapper />
                    </ProtectedRoute>
                }
            />


            <Route
                path="/my-reports"
                element={
                    <ProtectedRoute
                        allowedRoles={[
                            "citizen",
                        ]}
                    >
                        <MyReportsWrapper />
                    </ProtectedRoute>
                }
            />


            {/* ==================================================
                MUNICIPAL STAFF
            ================================================== */}

            <Route
                path="/municipal"
                element={
                    <ProtectedRoute
                        allowedRoles={[
                            "municipal",
                        ]}
                    >
                        <MunicipalWrapper />
                    </ProtectedRoute>
                }
            />


            {/* ==================================================
                ADMIN
            ================================================== */}

            <Route
                path="/admin"
                element={
                    <ProtectedRoute
                        allowedRoles={[
                            "admin",
                        ]}
                    >
                        <AdminWrapper />
                    </ProtectedRoute>
                }
            />


            {/* ==================================================
                UNKNOWN URL
            ================================================== */}

            <Route
                path="*"
                element={<RootRedirect />}
            />

        </Routes>
    );
}


// ============================================================
// MAIN APP
// ============================================================

export default function App() {
    return (
        <ErrorBoundary>
            <ThemeProvider>
                <AuthProvider>
                    <BrowserRouter>
                        <AppRoutes />
                    </BrowserRouter>
                </AuthProvider>
            </ThemeProvider>
        </ErrorBoundary>
    );
}