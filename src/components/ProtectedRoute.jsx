import React from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export function ProtectedRoute({ allowedRoles = [], children }) {
    const { currentUser, isAuthenticated, isLoading } = useAuth();
    const location = useLocation();

    if (isLoading) {
        return (
            <div style={{
                height: "100vh",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                background: "#f4f7f5",
                fontFamily: "sans-serif"
            }}>
                <div style={{ textAlign: "center" }}>
                    <div style={{ fontSize: "24px", fontWeight: "800", color: "#16a34a", marginBottom: "8px" }}>
                        CleanTrack AI
                    </div>
                    <p style={{ color: "#64748b", fontSize: "14px" }}>Verifying security session...</p>
                </div>
            </div>
        );
    }

    if (!isAuthenticated || !currentUser) {
        return <Navigate to="/login" state={{ from: location }} replace />;
    }

    if (allowedRoles.length > 0 && !allowedRoles.includes(currentUser.role)) {
        // Redirect unauthorized user to their role-specific dashboard
        if (currentUser.role === "admin") {
            return <Navigate to="/admin" replace />;
        } else if (currentUser.role === "municipal") {
            return <Navigate to="/municipal" replace />;
        } else {
            return <Navigate to="/citizen" replace />;
        }
    }

    return children;
}

export default ProtectedRoute;
