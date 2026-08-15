import React, { useState, useEffect, useMemo } from "react";
import {
    ArrowLeft,
    Truck,
    MapPin,
    AlertTriangle,
    CheckCircle,
    Clock,
    RefreshCw,
    Shield,
    Radio,
    Package,
    Navigation,
    Compass,
    CheckCheck,
    FileCheck,
    LayoutDashboard,
    Map as MapIcon,
    Users,
} from "lucide-react";

import { getAllReports, asyncFetchAllReports, verifyReport } from "../utils/reportStorage";
import { getDriverLocations, getDriverStatus, asyncFetchActiveDrivers } from "../utils/driverLocationStorage";
import CollectionMap from "../components/CollectionMap";
import "./AdminDashboard.css";

import { useAuth } from "../context/AuthContext";
import { supabase } from "../services/supabase";

function AdminDashboard({ onBack }) {
    const { currentUser, logout } = useAuth();
    const [reports, setReports] = useState(() => getAllReports());
    const [driverLocations, setDriverLocations] = useState(() => getDriverLocations());
    const [selectedDriverId, setSelectedDriverId] = useState(null);
    const [selectedReport, setSelectedReport] = useState(null);
    const [mobileTab, setMobileTab] = useState("overview");

    // Route state for inspecting a driver's route
    const [inspectedRouteData, setInspectedRouteData] = useState({
        driverId: null,
        coordinates: [],
        stops: [],
        distanceKm: "0.0",
        durationMin: 0,
        isLoading: false,
    });

    // --------------------------------------------------
    // LIVE PERIODIC, REALTIME & EVENT SYNC (Supabase Realtime + Periodic + Window Events)
    // --------------------------------------------------
    useEffect(() => {
        let isMounted = true;

        const syncData = async () => {
            try {
                const latestReports = await asyncFetchAllReports();
                if (isMounted && Array.isArray(latestReports)) {
                    setReports(latestReports);
                }
            } catch (err) {
                console.warn("Admin reports sync notice:", err?.message || err);
            }

            try {
                const activeDrivers = await asyncFetchActiveDrivers();
                if (isMounted && Array.isArray(activeDrivers)) {
                    setDriverLocations(activeDrivers);
                }
            } catch (err) {
                console.warn("Admin drivers sync notice:", err?.message || err);
            }
        };

        syncData();
        window.addEventListener("storage", syncData);
        window.addEventListener("cleantrack_reports_updated", syncData);
        window.addEventListener("cleantrack_driver_location_updated", syncData);

        let realtimeChannel = null;
        if (supabase) {
            try {
                realtimeChannel = supabase
                    .channel("admin-fleet-changes")
                    .on(
                        "postgres_changes",
                        { event: "*", schema: "public", table: "reports" },
                        () => {
                            syncData();
                        }
                    )
                    .on(
                        "postgres_changes",
                        { event: "*", schema: "public", table: "driver_locations" },
                        () => {
                            syncData();
                        }
                    )
                    .subscribe();
            } catch (e) {
                console.warn("Admin realtime subscription notice:", e);
            }
        }

        const intervalId = setInterval(syncData, 10000);

        return () => {
            isMounted = false;
            window.removeEventListener("storage", syncData);
            window.removeEventListener("cleantrack_reports_updated", syncData);
            window.removeEventListener("cleantrack_driver_location_updated", syncData);
            if (realtimeChannel && supabase) {
                try {
                    supabase.removeChannel(realtimeChannel);
                } catch {
                    // Ignore
                }
            }
            clearInterval(intervalId);
        };
    }, []);

    // Pending reports
    const pendingReports = useMemo(() => {
        return reports.filter((r) => r.status !== "collected" && r.status !== "verified");
    }, [reports]);

    const collectedReports = useMemo(() => {
        return reports.filter((r) => r.status === "collected");
    }, [reports]);

    const verifiedReports = useMemo(() => {
        return reports.filter((r) => r.verificationStatus === "verified" || r.status === "verified");
    }, [reports]);

    const highCount = pendingReports.filter((r) => r.severity === "High").length;
    const mediumCount = pendingReports.filter((r) => r.severity === "Medium").length;
    const lowCount = pendingReports.filter((r) => r.severity === "Low").length;

    // Processed drivers
    const processedDrivers = useMemo(() => {
        return driverLocations.map((drv) => {
            const status = getDriverStatus(drv);
            return {
                ...drv,
                status,
                assignedCount: pendingReports.length,
                collectedCount: collectedReports.length,
            };
        });
    }, [driverLocations, pendingReports.length, collectedReports.length]);

    // Counts
    const onlineDriversCount = processedDrivers.filter((d) => d.status === "Online").length;
    const staleDriversCount = processedDrivers.filter((d) => d.status === "Stale").length;
    const offlineDriversCount = processedDrivers.filter((d) => d.status === "Offline").length;

    const selectedDriver = useMemo(() => {
        return processedDrivers.find((d) => d.driverId === selectedDriverId) || null;
    }, [processedDrivers, selectedDriverId]);

    // Municipal Report Verification Handler
    const handleVerifyReport = (reportId) => {
        verifyReport(reportId, "verified");
        setReports(getAllReports());
    };

    // Haversine distance
    const getHaversineDistanceKm = (lat1, lon1, lat2, lon2) => {
        const R = 6371;
        const dLat = ((lat2 - lat1) * Math.PI) / 180;
        const dLon = ((lon2 - lon1) * Math.PI) / 180;
        const a =
            Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos((lat1 * Math.PI) / 180) *
                Math.cos((lat2 * Math.PI) / 180) *
                Math.sin(dLon / 2) *
                Math.sin(dLon / 2);
        const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        return R * c;
    };

    // OSRM driver route inspector
    const handleInspectDriverRoute = async (driver) => {
        if (!driver || typeof driver.latitude !== "number" || typeof driver.longitude !== "number") {
            alert("Driver location is invalid.");
            return;
        }

        setSelectedDriverId(driver.driverId);
        setInspectedRouteData((prev) => ({ ...prev, isLoading: true, driverId: driver.driverId }));

        const validPending = pendingReports.filter(
            (r) =>
                typeof r?.location?.latitude === "number" &&
                typeof r?.location?.longitude === "number"
        );

        if (validPending.length === 0) {
            setInspectedRouteData({
                driverId: driver.driverId,
                coordinates: [],
                stops: [],
                distanceKm: "0.0",
                durationMin: 0,
                isLoading: false,
            });
            return;
        }

        const unvisited = [...validPending];
        const orderedStops = [];
        let currentPos = { latitude: driver.latitude, longitude: driver.longitude };

        while (unvisited.length > 0) {
            let bestIndex = 0;
            let bestScore = Infinity;

            for (let i = 0; i < unvisited.length; i++) {
                const rep = unvisited[i];
                const dist = getHaversineDistanceKm(
                    currentPos.latitude,
                    currentPos.longitude,
                    rep.location.latitude,
                    rep.location.longitude
                );
                const weight = rep.severity === "High" ? 10 : (rep.severity === "Medium" ? 3 : 1);
                const score = dist / weight;

                if (score < bestScore) {
                    bestScore = score;
                    bestIndex = i;
                }
            }

            const nextStop = unvisited.splice(bestIndex, 1)[0];
            orderedStops.push(nextStop);
            currentPos = { latitude: nextStop.location.latitude, longitude: nextStop.location.longitude };
        }

        const waypoints = [`${driver.longitude},${driver.latitude}`];
        orderedStops.forEach((stop) => {
            waypoints.push(`${stop.location.longitude},${stop.location.latitude}`);
        });

        const osrmUrl = `https://router.project-osrm.org/route/v1/driving/${waypoints.join(
            ";"
        )}?overview=full&geometries=geojson`;

        try {
            const res = await fetch(osrmUrl);
            const data = await res.json();

            if (data.code === "Ok" && data.routes && data.routes.length > 0) {
                const route = data.routes[0];
                const leafletCoords = route.geometry.coordinates.map(([lon, lat]) => [lat, lon]);
                setInspectedRouteData({
                    driverId: driver.driverId,
                    coordinates: leafletCoords,
                    stops: orderedStops,
                    distanceKm: (route.distance / 1000).toFixed(1),
                    durationMin: Math.round(route.duration / 60),
                    isLoading: false,
                });
            } else {
                throw new Error("Invalid OSRM route data");
            }
        } catch {
            const fallbackCoords = [[driver.latitude, driver.longitude]];
            orderedStops.forEach((stop) => fallbackCoords.push([stop.location.latitude, stop.location.longitude]));
            setInspectedRouteData({
                driverId: driver.driverId,
                coordinates: fallbackCoords,
                stops: orderedStops,
                distanceKm: "Direct",
                durationMin: 15,
                isLoading: false,
            });
        }
    };

    const formatTimeAgo = (isoString) => {
        if (!isoString) return "No updates";
        const date = new Date(isoString);
        if (isNaN(date.getTime())) return "No updates";
        const seconds = Math.floor((Date.now() - date.getTime()) / 1000);
        if (seconds < 10) return "Just now";
        if (seconds < 60) return `${seconds}s ago`;
        const mins = Math.floor(seconds / 60);
        if (mins < 60) return `${mins}m ago`;
        return date.toLocaleTimeString();
    };

    return (
        <div className="admin-page">
            {/* HEADER */}
            <header className="admin-header">
                <button className="back-button" onClick={onBack}>
                    <ArrowLeft size={20} />
                    Back
                </button>

                <div className="admin-title">
                    <div className="shield-icon">
                        <Shield size={26} />
                    </div>
                    <div>
                        <h1>Municipal Admin & Operations Portal</h1>
                        <p>Real-Time Driver Tracking, Operational Analytics & Municipal Verification</p>
                    </div>
                </div>

                <div className="admin-header-right">
                    <button
                        className="refresh-button"
                        onClick={async () => {
                            try {
                                const latestReports = await asyncFetchAllReports();
                                if (Array.isArray(latestReports)) setReports(latestReports);
                            } catch { /* retain current */ }
                            try {
                                const activeDrivers = await asyncFetchActiveDrivers();
                                if (Array.isArray(activeDrivers)) setDriverLocations(activeDrivers);
                            } catch { /* retain current */ }
                        }}
                        title="Refresh fleet data"
                    >
                        <RefreshCw size={18} />
                    </button>

                    <div className="live-broadcast-pill">
                        <Radio size={15} className="pulse-icon" />
                        Live Fleet Sync
                    </div>

                    {currentUser && (
                        <div style={{ display: "flex", alignItems: "center", gap: "8px", marginLeft: "8px" }}>
                            <span style={{ fontSize: "12px", fontWeight: "700", color: "#9333ea", background: "#f3e8ff", border: "1px solid #e9d5ff", padding: "5px 12px", borderRadius: "20px" }}>
                                🛡️ {currentUser.name} (Admin)
                            </span>
                            <button
                                onClick={logout}
                                style={{ padding: "6px 14px", borderRadius: "20px", background: "#f1f5f9", border: "1px solid #cbd5e1", color: "#334155", fontSize: "12px", fontWeight: "700", cursor: "pointer" }}
                            >
                                Logout
                            </button>
                        </div>
                    )}
                </div>
            </header>

            {/* MAIN CONTENT */}
            <main className="admin-content">
                {/* METRICS STRIP */}
                <section className="admin-metrics-grid">
                    <div className="metric-card green">
                        <div className="metric-icon">
                            <Truck size={22} />
                        </div>
                        <div>
                            <span>Active Drivers (Online)</span>
                            <strong>{onlineDriversCount}</strong>
                            <p style={{ fontSize: "11px", color: "#64748b", margin: 0 }}>
                                {staleDriversCount} Stale • {offlineDriversCount} Offline
                            </p>
                        </div>
                    </div>

                    <div className="metric-card red">
                        <div className="metric-icon">
                            <AlertTriangle size={22} />
                        </div>
                        <div>
                            <span>High Priority Pending</span>
                            <strong>{highCount}</strong>
                        </div>
                    </div>

                    <div className="metric-card amber">
                        <div className="metric-icon">
                            <Clock size={22} />
                        </div>
                        <div>
                            <span>Collected (Awaiting Verification)</span>
                            <strong>{collectedReports.length}</strong>
                        </div>
                    </div>

                    <div className="metric-card blue">
                        <div className="metric-icon">
                            <CheckCircle size={22} />
                        </div>
                        <div>
                            <span>Municipally Verified</span>
                            <strong>{verifiedReports.length}</strong>
                        </div>
                    </div>
                </section>

                {/* BUILT-IN MAP SECTION */}
                <section className="admin-map-card">
                    <div className="admin-map-header">
                        <div>
                            <h2>Operational Fleet & Waste Map</h2>
                            <p>Simultaneous live map showing active driver positions (🚛) and waste sites (🔴 🟠 🟢).</p>
                        </div>

                        <div className="map-legend">
                            <span className="legend-item"><span className="legend-dot high"></span> High</span>
                            <span className="legend-item"><span className="legend-dot medium"></span> Medium</span>
                            <span className="legend-item"><span className="legend-dot low"></span> Low</span>
                            <span className="legend-item"><span className="legend-dot driver-online"></span> 🚛 Driver (Online)</span>
                            <span className="legend-item"><span className="legend-dot driver-offline"></span> 🚛 Driver (Stale/Offline)</span>
                        </div>
                    </div>

                    {processedDrivers.length === 0 && (
                        <div className="gps-notice-bar">
                            <Compass size={16} />
                            <span>No active drivers broadcasting live location. Open Driver Dashboard in another tab to stream location.</span>
                        </div>
                    )}

                    <CollectionMap
                        reports={pendingReports}
                        driverLocations={processedDrivers}
                        selectedReportId={selectedReport?.id}
                        selectedDriverId={selectedDriverId}
                        onSelectReport={(rep) => {
                            setSelectedReport(rep);
                            setSelectedDriverId(null);
                        }}
                        onSelectDriver={(drv) => {
                            handleInspectDriverRoute(drv);
                        }}
                        routeCoordinates={inspectedRouteData.coordinates}
                        routeStops={inspectedRouteData.stops}
                    />
                </section>

                {/* MUNICIPAL VERIFICATION WORKFLOW SECTION */}
                <section className="verification-panel">
                    <div className="panel-heading">
                        <div>
                            <h2>Municipal Verification Authority</h2>
                            <p>Review collected reports and officially verify waste clearance to update citizen cleanliness scores.</p>
                        </div>
                        <span className="drivers-count-badge">
                            {reports.length} Total System Reports
                        </span>
                    </div>

                    <div className="verification-cards-grid">
                        {reports.length === 0 ? (
                            <div className="empty-panel-card">
                                <FileCheck size={42} />
                                <h3>No Reports in System</h3>
                                <p>When citizens submit waste reports and drivers collect them, they will appear here for municipal verification.</p>
                            </div>
                        ) : (
                            reports.map((report) => {
                                const isVerified = report.verificationStatus === "verified" || report.status === "verified";
                                const isCollected = report.status === "collected";

                                return (
                                    <div key={report.id} className={`verification-card ${isVerified ? "verified" : (isCollected ? "collected" : "pending")}`}>
                                        <div className="ver-card-header">
                                            <span className={`ver-badge ${isVerified ? "verified" : (isCollected ? "collected" : "pending")}`}>
                                                {isVerified ? "✓ Municipally Verified" : (isCollected ? "🚛 Collected (Pending Verification)" : "⏳ Reported")}
                                            </span>
                                            <span className="ver-id">{report.id}</span>
                                        </div>

                                        {/* WASTE PHOTO DISPLAY */}
                                        <div className="ver-card-photo">
                                            {report.image ? (
                                                <img src={report.image} alt={`Waste report ${report.id}`} />
                                            ) : (
                                                <div className="no-photo-fallback">
                                                    <AlertTriangle size={18} />
                                                    <span>Photo unavailable</span>
                                                </div>
                                            )}
                                        </div>

                                        <div className="ver-card-body">
                                            <h4>{report.category || "Waste Report"}</h4>
                                            <p className="ver-sub">
                                                Severity: <strong className={`severity-tag ${report.severity?.toLowerCase()}`}>{report.severity || "Low"}</strong> • Objects: <strong>{report.objectCount ?? 0}</strong> • AI Confidence: <strong>{Math.round((report.confidence || 0) * 100)}%</strong>
                                            </p>

                                            <div className="ver-details-row">
                                                <span>Reporter:</span>
                                                <strong>{report.reporterName || report.userId || "Citizen User"}</strong>
                                            </div>

                                            <div className="ver-details-row">
                                                <span>📍 Location:</span>
                                                {typeof report.location?.latitude === "number" && typeof report.location?.longitude === "number" ? (
                                                    <strong>
                                                        {report.location.latitude.toFixed(5)}, {report.location.longitude.toFixed(5)}
                                                        {typeof report.location.accuracy === "number" ? ` (±${Math.round(report.location.accuracy)}m)` : ""}
                                                    </strong>
                                                ) : (
                                                    <strong style={{ color: "#dc2626" }}>Location not available</strong>
                                                )}
                                            </div>

                                            <div className="ver-details-row">
                                                <span>Reported At:</span>
                                                <strong>{new Date(report.createdAt).toLocaleString()}</strong>
                                            </div>

                                            <div className="ver-actions-group">
                                                {typeof report.location?.latitude === "number" && (
                                                    <button
                                                        type="button"
                                                        className="map-focus-btn"
                                                        onClick={() => {
                                                            setSelectedReport(report);
                                                            window.scrollTo({ top: 400, behavior: "smooth" });
                                                        }}
                                                    >
                                                        <MapPin size={14} />
                                                        View on Map
                                                    </button>
                                                )}

                                                {!isVerified && (
                                                    <button
                                                        className="verify-action-btn"
                                                        onClick={() => handleVerifyReport(report.id)}
                                                    >
                                                        <FileCheck size={16} />
                                                        Officially Verify Report
                                                    </button>
                                                )}
                                            </div>

                                            {isVerified && (
                                                <div className="verified-stamp">
                                                    <CheckCheck size={16} />
                                                    Verified & Counted in Cleanliness Score
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                );
                            })
                        )}
                    </div>
                </section>

                {/* DRIVER MANAGEMENT PANEL */}
                <section className="drivers-panel">
                    <div className="panel-heading">
                        <div>
                            <h2>Active Drivers Fleet</h2>
                            <p>Real-time location status and active collection route management.</p>
                        </div>
                        <span className="drivers-count-badge">
                            {processedDrivers.length} Registered Drivers
                        </span>
                    </div>

                    {processedDrivers.length === 0 ? (
                        <div className="empty-panel-card">
                            <Truck size={42} />
                            <h3>No Active Drivers Broadcasting</h3>
                            <p>When drivers open the Driver Dashboard and allow location access, their live location will automatically stream here.</p>
                        </div>
                    ) : (
                        <div className="drivers-cards-grid">
                            {processedDrivers.map((driver) => {
                                const isSelected = driver.driverId === selectedDriverId;
                                return (
                                    <div
                                        key={driver.driverId}
                                        className={`driver-card ${driver.status.toLowerCase()} ${isSelected ? "selected" : ""}`}
                                    >
                                        <div className="driver-card-top">
                                            <div className="driver-avatar">
                                                <Truck size={20} />
                                            </div>
                                            <div>
                                                <h4>{driver.driverId}</h4>
                                                <span className={`status-pill ${driver.status.toLowerCase()}`}>
                                                    {driver.status}
                                                </span>
                                            </div>
                                        </div>

                                        <div className="driver-card-details">
                                            <div className="detail-row">
                                                <span>GPS Coordinates:</span>
                                                <strong>{driver.latitude.toFixed(5)}, {driver.longitude.toFixed(5)}</strong>
                                            </div>
                                            <div className="detail-row">
                                                <span>Last Location Update:</span>
                                                <strong>{formatTimeAgo(driver.updatedAt)}</strong>
                                            </div>
                                            <div className="detail-row">
                                                <span>Assigned Pending:</span>
                                                <strong>{driver.assignedCount} reports</strong>
                                            </div>
                                            <div className="detail-row">
                                                <span>Total Collected:</span>
                                                <strong>{driver.collectedCount} reports</strong>
                                            </div>
                                        </div>

                                        <button
                                            className="inspect-route-btn"
                                            onClick={() => handleInspectDriverRoute(driver)}
                                        >
                                            <Navigation size={16} />
                                            Inspect Route & Track
                                        </button>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </section>

                {/* ROUTE INSPECTION SUMMARY */}
                {selectedDriver && inspectedRouteData.stops.length > 0 && (
                    <section className="inspected-route-card">
                        <div className="route-card-header">
                            <div>
                                <h3>Active Route for {selectedDriver.driverId}</h3>
                                <p>
                                    {inspectedRouteData.stops.length} stops • {inspectedRouteData.distanceKm} km • ~{inspectedRouteData.durationMin} min
                                </p>
                            </div>
                            <button className="close-route-btn" onClick={() => setSelectedDriverId(null)}>
                                Close Inspector
                            </button>
                        </div>

                        <div className="route-stops-horizontal">
                            {inspectedRouteData.stops.map((stop, idx) => (
                                <div key={stop.id || idx} className="route-stop-pill">
                                    <span className="stop-num">#{idx + 1}</span>
                                    <span className="stop-category">{stop.category}</span>
                                    <span className={`severity-tag ${stop.severity.toLowerCase()}`}>
                                        {stop.severity}
                                    </span>
                                </div>
                            ))}
                        </div>
                    </section>
                )}
            </main>

            {/* MOBILE BOTTOM NAVIGATION */}
            <nav className="mobile-bottom-nav">
                <button
                    className={`nav-item ${mobileTab === "overview" ? "active" : ""}`}
                    onClick={() => {
                        setMobileTab("overview");
                        window.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                >
                    <LayoutDashboard size={20} />
                    <span>Overview</span>
                </button>
                <button
                    className={`nav-item ${mobileTab === "map" ? "active" : ""}`}
                    onClick={() => {
                        setMobileTab("map");
                        const el = document.querySelector(".admin-map-card");
                        if (el) el.scrollIntoView({ behavior: "smooth" });
                    }}
                >
                    <MapIcon size={20} />
                    <span>Map</span>
                </button>
                <button
                    className={`nav-item ${mobileTab === "drivers" ? "active" : ""}`}
                    onClick={() => {
                        setMobileTab("drivers");
                        const el = document.querySelector(".drivers-panel");
                        if (el) el.scrollIntoView({ behavior: "smooth" });
                    }}
                >
                    <Truck size={20} />
                    <span>Drivers ({onlineDriversCount})</span>
                </button>
                <button
                    className={`nav-item ${mobileTab === "verification" ? "active" : ""}`}
                    onClick={() => {
                        setMobileTab("verification");
                        const el = document.querySelector(".verification-panel");
                        if (el) el.scrollIntoView({ behavior: "smooth" });
                    }}
                >
                    <FileCheck size={20} />
                    <span>Verify</span>
                </button>
            </nav>
        </div>
    );
}

export default AdminDashboard;
