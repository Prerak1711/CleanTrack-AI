import React from "react";
import { BrowserRouter, Routes, Route, Navigate, useNavigate } from "react-router-dom";

import { AuthProvider, useAuth } from "./context/AuthContext";
import ProtectedRoute from "./components/ProtectedRoute";

import Login from "./pages/Login";
import Home from "./pages/home";
import ReportWaste from "./pages/ReportWaste";
import DriverDashboard from "./pages/DriverDashboard";
import AdminDashboard from "./pages/AdminDashboard";
import MyReports from "./pages/MyReports";

// Catch unexpected UI errors & prevent white screen
class ErrorBoundary extends React.Component {
    constructor(props) {
        super(props);
        this.state = { hasError: false, error: null };
    }

    static getDerivedStateFromError(error) {
        return { hasError: true, error };
    }

    componentDidCatch(error, errorInfo) {
        console.error("Uncaught CleanTrack Error:", error, errorInfo);
    }

    render() {
        if (this.state.hasError) {
            return (
                <div
                    style={{
                        padding: "40px 20px",
                        maxWidth: "600px",
                        margin: "60px auto",
                        textAlign: "center",
                        fontFamily: "system-ui, sans-serif",
                        background: "#ffffff",
                        borderRadius: "16px",
                        boxShadow: "0 10px 30px rgba(0,0,0,0.1)",
                        border: "1px solid #fee2e2",
                    }}
                >
                    <h2 style={{ color: "#dc2626", marginBottom: "12px", fontSize: "22px" }}>
                        ⚠️ CleanTrack AI Application Interface Error
                    </h2>
                    <p style={{ color: "#475569", fontSize: "14px", marginBottom: "24px", lineHeight: "1.5" }}>
                        {this.state.error?.message || "An unexpected error occurred while loading this page."}
                    </p>
                    <div style={{ display: "flex", gap: "12px", justifyContent: "center" }}>
                        <button
                            onClick={() => {
                                window.location.href = "/login";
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
                            Go to Login Screen
                        </button>
                        <button
                            onClick={() => {
                                localStorage.clear();
                                window.location.href = "/";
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
                            Reset Data & Reload
                        </button>
                    </div>
                </div>
            );
        }
        return this.props.children;
    }
}

// Root Redirection Controller based on auth state & role
function RootRedirect() {
    const { currentUser, isAuthenticated, isLoading } = useAuth();

    if (isLoading) {
        return (
            <div style={{ height: "100vh", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "sans-serif" }}>
                <div style={{ textAlign: "center" }}>
                    <div style={{ fontSize: "22px", fontWeight: "800", color: "#16a34a" }}>CleanTrack AI</div>
                    <p style={{ fontSize: "13px", color: "#64748b", marginTop: "6px" }}>Loading dashboard...</p>
                </div>
            </div>
        );
    }

    if (!isAuthenticated || !currentUser) {
        return <Navigate to="/login" replace />;
    }

    if (currentUser.role === "admin") {
        return <Navigate to="/admin" replace />;
    } else if (currentUser.role === "municipal") {
        return <Navigate to="/municipal" replace />;
    } else {
        return <Navigate to="/citizen" replace />;
    }
}

// Container Wrappers with React Router navigation handling
function CitizenHomeWrapper() {
    const navigate = useNavigate();
    return (
        <Home
            onReportWaste={() => navigate("/report-waste")}
            onMyReports={() => navigate("/my-reports")}
        />
    );
}

function ReportWasteWrapper() {
    const navigate = useNavigate();
    return <ReportWaste onBack={() => navigate("/citizen")} />;
}

function MyReportsWrapper() {
    const navigate = useNavigate();
    return <MyReports onBack={() => navigate("/citizen")} />;
}

function MunicipalWrapper() {
    const navigate = useNavigate();
    return <DriverDashboard onBack={() => navigate(-1)} />;
}

function AdminWrapper() {
    const navigate = useNavigate();
    return <AdminDashboard onBack={() => navigate(-1)} />;
}

function AppRoutes() {
    return (
        <Routes>
            {/* ROOT / DEFAULT REDIRECT */}
            <Route path="/" element={<RootRedirect />} />

            {/* PUBLIC / LOGIN */}
            <Route path="/login" element={<Login />} />

            {/* CITIZEN PROTECTED ROUTES */}
            <Route
                path="/citizen"
                element={
                    <ProtectedRoute allowedRoles={["citizen"]}>
                        <CitizenHomeWrapper />
                    </ProtectedRoute>
                }
            />
            <Route
                path="/report-waste"
                element={
                    <ProtectedRoute allowedRoles={["citizen"]}>
                        <ReportWasteWrapper />
                    </ProtectedRoute>
                }
            />
            <Route
                path="/my-reports"
                element={
                    <ProtectedRoute allowedRoles={["citizen"]}>
                        <MyReportsWrapper />
                    </ProtectedRoute>
                }
            />

            {/* MUNICIPAL STAFF PROTECTED ROUTES */}
            <Route
                path="/municipal"
                element={
                    <ProtectedRoute allowedRoles={["municipal"]}>
                        <MunicipalWrapper />
                    </ProtectedRoute>
                }
            />

            {/* ADMIN PROTECTED ROUTES */}
            <Route
                path="/admin"
                element={
                    <ProtectedRoute allowedRoles={["admin"]}>
                        <AdminWrapper />
                    </ProtectedRoute>
                }
            />

            {/* FALLBACK ROUTE */}
            <Route path="*" element={<RootRedirect />} />
        </Routes>
    );
}

export default function App() {
    return (
        <ErrorBoundary>
            <AuthProvider>
                <BrowserRouter>
                    <AppRoutes />
                </BrowserRouter>
            </AuthProvider>
        </ErrorBoundary>
    );
}