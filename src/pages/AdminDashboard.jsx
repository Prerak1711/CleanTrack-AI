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
    Camera,
    Check,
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
    const [isRefreshing, setIsRefreshing] = useState(false);

    // Route state for inspecting a driver's route
    const [inspectedRouteData, setInspectedRouteData] = useState({
        driverId: null,
        coordinates: [],
        stops: [],
        distanceKm: "0.0",
        durationMin: 0,
        isLoading: false,
    });

    // Authoritative Sync
    useEffect(() => {
        let isMounted = true;
        let realtimeChannel = null;

        const syncAll = async () => {
            try {
                const latestReports = await asyncFetchAllReports();
                if (isMounted && Array.isArray(latestReports)) {
                    setReports(latestReports);
                }
            } catch (err) {
                console.warn("ADMIN: Failed to fetch backend reports:", err);
            }

            try {
                const activeDrivers = await asyncFetchActiveDrivers();
                if (isMounted && Array.isArray(activeDrivers)) {
                    setDriverLocations(activeDrivers);
                }
            } catch (err) {
                console.warn("ADMIN: Failed to fetch active drivers:", err);
            }
        };

        syncAll();

        const handleStorageChange = () => syncAll();
        window.addEventListener("storage", handleStorageChange);
        window.addEventListener("cleantrack_reports_updated", handleStorageChange);

        if (supabase) {
            try {
                realtimeChannel = supabase
                    .channel("admin-realtime-sync")
                    .on("postgres_changes", { event: "*", schema: "public", table: "reports" }, () => syncAll())
                    .on("postgres_changes", { event: "*", schema: "public", table: "driver_locations" }, () => syncAll())
                    .subscribe();
            } catch (err) {
                console.warn("Supabase realtime sync warning:", err);
            }
        }

        const intervalId = setInterval(syncAll, 6000);

        return () => {
            isMounted = false;
            window.removeEventListener("storage", handleStorageChange);
            window.removeEventListener("cleantrack_reports_updated", handleStorageChange);
            if (realtimeChannel && supabase) supabase.removeChannel(realtimeChannel);
            clearInterval(intervalId);
        };
    }, []);

    // Filter Reports
    const pendingReports = useMemo(() => {
        return reports.filter((r) => r.status !== "collected" && r.status !== "verified");
    }, [reports]);

    const collectedReports = useMemo(() => {
        return reports.filter((r) => r.status === "collected");
    }, [reports]);

    const verifiedReports = useMemo(() => {
        return reports.filter((r) => r.verificationStatus === "verified" || r.status === "verified");
    }, [reports]);

    const highCount = useMemo(() => {
        return pendingReports.filter((r) => r.severity === "High").length;
    }, [pendingReports]);

    // Drivers list with online/offline status
    const processedDrivers = useMemo(() => {
        const now = Date.now();
        const baseDrivers = [...driverLocations];

        if (baseDrivers.length === 0) {
            const hasActivity = pendingReports.length > 0 || collectedReports.length > 0;
            if (hasActivity) {
                baseDrivers.push({
                    driverId: "driver-01",
                    driverName: "Municipal Driver 1",
                    latitude: 23.0225,
                    longitude: 72.5714,
                    status: "Online",
                    updatedAt: new Date().toISOString(),
                });
            }
        }

        return baseDrivers.map((driver) => {
            const status = getDriverStatus(driver.updatedAt, driver.status);
            return {
                ...driver,
                status,
                lastSeenSeconds: driver.updatedAt ? Math.floor((now - new Date(driver.updatedAt).getTime()) / 1000) : null,
            };
        });
    }, [driverLocations, pendingReports.length, collectedReports.length]);

    const onlineDriversCount = processedDrivers.filter((d) => d.status === "Online").length;
    const staleDriversCount = processedDrivers.filter((d) => d.status === "Stale").length;
    const offlineDriversCount = processedDrivers.filter((d) => d.status === "Offline").length;

    const selectedDriver = useMemo(() => {
        return processedDrivers.find((d) => d.driverId === selectedDriverId) || null;
    }, [processedDrivers, selectedDriverId]);

    // Verify report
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

    // OSRM driver route inspection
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

            if (data.code === "Ok" && data.routes && data.routes[0]) {
                const bestRoute = data.routes[0];
                const coordinates = bestRoute.geometry.coordinates.map((coord) => [coord[1], coord[0]]);
                const distanceKm = (bestRoute.distance / 1000).toFixed(1);
                const durationMin = Math.ceil(bestRoute.duration / 60);

                setInspectedRouteData({
                    driverId: driver.driverId,
                    stops: orderedStops,
                    distanceKm,
                    durationMin,
                    coordinates,
                    isLoading: false,
                });
            }
        } catch (err) {
            console.warn("OSRM Route inspection fallback:", err);
            const straight = [
                [driver.latitude, driver.longitude],
                ...orderedStops.map((s) => [s.location.latitude, s.location.longitude]),
            ];
            setInspectedRouteData({
                driverId: driver.driverId,
                stops: orderedStops,
                distanceKm: (orderedStops.length * 1.5).toFixed(1),
                durationMin: orderedStops.length * 4,
                coordinates: straight,
                isLoading: false,
            });
        }
    };

    // Formatters
    const formatDateTime = (dateStr) => {
        if (!dateStr) return "N/A";
        try {
            const d = new Date(dateStr);
            return d.toLocaleDateString("en-GB", {
                day: "numeric",
                month: "short",
                year: "numeric",
                hour: "2-digit",
                minute: "2-digit",
            });
        } catch {
            return "N/A";
        }
    };

    const getSeverityClass = (severity) => {
        switch (severity) {
            case "High": return "high";
            case "Medium": return "medium";
            default: return "low";
        }
    };

    const handleManualRefresh = async () => {
        setIsRefreshing(true);
        try {
            const latest = await asyncFetchAllReports();
            if (Array.isArray(latest)) setReports(latest);
            const activeDrivers = await asyncFetchActiveDrivers();
            if (Array.isArray(activeDrivers)) setDriverLocations(activeDrivers);
        } finally {
            setTimeout(() => setIsRefreshing(false), 500);
        }
    };

    return (
        <div className="admin-page">
            {/* HEADER */}
            <header className="admin-header">
                <div className="admin-header-left">
                    <button className="back-button" onClick={onBack} title="Back">
                        <ArrowLeft size={18} />
                    </button>
                    <div className="admin-brand">
                        <div className="brand-badge">CleanTrack AI</div>
                        <h1>Municipal Authority</h1>
                    </div>
                </div>

                <div className="admin-header-right">
                    <div className="live-sync-pill">
                        <Radio size={13} className="pulse-icon" />
                        Live Sync
                    </div>

                    <button
                        className="refresh-icon-btn"
                        onClick={handleManualRefresh}
                        disabled={isRefreshing}
                        title="Refresh data"
                    >
                        <RefreshCw size={16} className={isRefreshing ? "spin-icon" : ""} />
                    </button>

                    {currentUser && (
                        <button className="logout-pill-btn" onClick={logout} title="Sign out">
                            Logout
                        </button>
                    )}
                </div>
            </header>

            {/* MAIN CONTENT */}
            <main className="admin-main-container">
                {/* 1. SUMMARY BANNER */}
                <section className="admin-summary-banner" id="admin-overview">
                    <div className="summary-text-block">
                        <h2>Municipal Verification Authority</h2>
                        <p>Review collected reports and officially verify waste clearance.</p>
                    </div>
                    <div className="total-reports-badge">
                        {reports.length} Total System Reports
                    </div>
                </section>

                {/* 2. 4-METRICS KPI GRID */}
                <section className="admin-kpi-grid">
                    <div className="admin-kpi-card green">
                        <div className="kpi-icon-wrap">
                            <Truck size={20} />
                        </div>
                        <div className="kpi-details">
                            <span className="kpi-tag">Active Drivers</span>
                            <strong className="kpi-num">{onlineDriversCount}</strong>
                            <span className="kpi-sub">{staleDriversCount} Stale • {offlineDriversCount} Offline</span>
                        </div>
                    </div>

                    <div className="admin-kpi-card red">
                        <div className="kpi-icon-wrap">
                            <AlertTriangle size={20} />
                        </div>
                        <div className="kpi-details">
                            <span className="kpi-tag">High Priority</span>
                            <strong className="kpi-num">{highCount}</strong>
                            <span className="kpi-sub">Immediate Action</span>
                        </div>
                    </div>

                    <div className="admin-kpi-card amber">
                        <div className="kpi-icon-wrap">
                            <Clock size={20} />
                        </div>
                        <div className="kpi-details">
                            <span className="kpi-tag">Collected (Awaiting)</span>
                            <strong className="kpi-num">{collectedReports.length}</strong>
                            <span className="kpi-sub">Ready for Verification</span>
                        </div>
                    </div>

                    <div className="admin-kpi-card blue">
                        <div className="kpi-icon-wrap">
                            <CheckCircle size={20} />
                        </div>
                        <div className="kpi-details">
                            <span className="kpi-tag">Municipally Verified</span>
                            <strong className="kpi-num">{verifiedReports.length}</strong>
                            <span className="kpi-sub">Points Distributed</span>
                        </div>
                    </div>
                </section>

                {/* 3. OPERATIONAL FLEET MAP */}
                <section className="admin-map-section" id="admin-map">
                    <div className="map-title-row">
                        <div>
                            <h3>Operational Fleet & Waste Map</h3>
                            <p>Live active driver locations (🚛) and waste hotspots (🔴 🟠 🟢).</p>
                        </div>
                        <div className="map-legend-group">
                            <span className="legend-chip"><span className="dot high"></span> High</span>
                            <span className="legend-chip"><span className="dot medium"></span> Med</span>
                            <span className="legend-chip"><span className="dot low"></span> Low</span>
                            <span className="legend-chip"><span className="dot driver"></span> 🚛 Driver</span>
                        </div>
                    </div>

                    {processedDrivers.length === 0 && (
                        <div className="map-notice-bar">
                            <Compass size={15} />
                            <span>No active drivers broadcasting GPS. Open Driver Dashboard to stream position.</span>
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
                        onSelectDriver={(drv) => handleInspectDriverRoute(drv)}
                        routeCoordinates={inspectedRouteData.coordinates}
                        routeStops={inspectedRouteData.stops}
                        height="clamp(280px, 38vh, 480px)"
                    />
                </section>

                {/* 4. COLLECTION / VERIFICATION REPORTS LIST */}
                <section className="admin-verification-section" id="admin-verify">
                    <div className="section-title-row">
                        <h2>Collection / Verification Reports</h2>
                        <span className="pending-pill">{pendingReports.length} pending</span>
                    </div>

                    {reports.length === 0 ? (
                        <div className="empty-reports-panel">
                            <FileCheck size={44} color="#94a3b8" />
                            <h3>No Reports in System</h3>
                            <p>Submitted reports by citizens and drivers will appear here for verification.</p>
                        </div>
                    ) : (
                        <div className="admin-reports-stack">
                            {reports.map((report) => {
                                const isVerified = report.verificationStatus === "verified" || report.status === "verified";
                                const isCollected = report.status === "collected";

                                return (
                                    <article
                                        className={`admin-report-card ${isVerified ? "is-verified" : (isCollected ? "is-collected" : "is-pending")}`}
                                        key={report.id}
                                    >
                                        {/* Status Header Bar */}
                                        <div className="report-card-top">
                                            <span className={`status-pill ${isVerified ? "verified" : (isCollected ? "collected" : "reported")}`}>
                                                {isVerified ? "✓ Municipally Verified" : (isCollected ? "🚛 Collected" : "⏳ REPORTED")}
                                            </span>
                                            <span className="report-code">{report.id}</span>
                                        </div>

                                        {/* Card Photo */}
                                        {report.image && (
                                            <div className="report-photo-wrap">
                                                <img src={report.image} alt={report.category || "Waste site"} loading="lazy" />
                                                <span className="photo-tag">
                                                    <Camera size={12} /> AI Evidence
                                                </span>
                                            </div>
                                        )}

                                        {/* Category Name */}
                                        <h3 className="report-category-heading">
                                            {report.category || "No waste detected"}
                                        </h3>

                                        {/* 2x2 Metric Grid */}
                                        <div className="report-2x2-grid">
                                            <div className="metric-box">
                                                <span className="box-title">Severity</span>
                                                <strong className={`box-val ${getSeverityClass(report.severity)}`}>
                                                    {(report.severity || "LOW").toUpperCase()}
                                                </strong>
                                            </div>

                                            <div className="metric-box">
                                                <span className="box-title">AI Confidence</span>
                                                <strong className="box-val">
                                                    {Math.round((report.confidence || 0) * 100)}%
                                                </strong>
                                            </div>

                                            <div className="metric-box">
                                                <span className="box-title">Objects</span>
                                                <strong className="box-val">
                                                    {report.objectCount ?? 0}
                                                </strong>
                                            </div>

                                            <div className="metric-box">
                                                <span className="box-title">Category</span>
                                                <strong className="box-val truncate">
                                                    {report.category || "Waste"}
                                                </strong>
                                            </div>
                                        </div>

                                        {/* Clean Metadata Rows (Label strictly ABOVE value!) */}
                                        <div className="report-meta-rows">
                                            <div className="meta-row-item">
                                                <span className="meta-header">👤 Reporter</span>
                                                <strong className="meta-content">
                                                    {report.reporterName || report.userId || "Citizen User"}
                                                </strong>
                                            </div>

                                            <div className="meta-row-item">
                                                <span className="meta-header">📍 Location</span>
                                                <strong className="meta-content">
                                                    {typeof report.location?.latitude === "number"
                                                        ? `${report.location.latitude.toFixed(5)}, ${report.location.longitude.toFixed(5)}`
                                                        : "Coordinates N/A"}
                                                    {report.location?.accuracy
                                                        ? ` (±${Math.round(report.location.accuracy)} m)`
                                                        : ""}
                                                </strong>
                                            </div>

                                            <div className="meta-row-item">
                                                <span className="meta-header">🕐 Reported</span>
                                                <strong className="meta-content">
                                                    {formatDateTime(report.createdAt)}
                                                </strong>
                                            </div>

                                            {report.collectedAt && (
                                                <div className="meta-row-item">
                                                    <span className="meta-header">🚛 Collected</span>
                                                    <strong className="meta-content">
                                                        {formatDateTime(report.collectedAt)}
                                                    </strong>
                                                </div>
                                            )}

                                            {report.verifiedAt && (
                                                <div className="meta-row-item">
                                                    <span className="meta-header">✓ Verified</span>
                                                    <strong className="meta-content">
                                                        {formatDateTime(report.verifiedAt)}
                                                    </strong>
                                                </div>
                                            )}
                                        </div>

                                        {/* Actions Group */}
                                        <div className="report-action-buttons">
                                            <button
                                                className="btn-view-map"
                                                onClick={() => {
                                                    setSelectedReport(report);
                                                    const el = document.getElementById("admin-map");
                                                    if (el) el.scrollIntoView({ behavior: "smooth" });
                                                }}
                                            >
                                                <MapPin size={16} /> View on Map
                                            </button>

                                            {isVerified ? (
                                                <div className="verified-done-chip">
                                                    <CheckCheck size={16} /> Officially Verified
                                                </div>
                                            ) : (
                                                <button
                                                    className="btn-verify-dominant"
                                                    onClick={() => handleVerifyReport(report.id)}
                                                >
                                                    <FileCheck size={16} /> Officially Verify Report
                                                </button>
                                            )}
                                        </div>
                                    </article>
                                );
                            })}
                        </div>
                    )}
                </section>

                {/* 5. DRIVERS FLEET PANEL */}
                <section className="admin-drivers-section" id="admin-drivers">
                    <div className="section-title-row">
                        <h2>Active Drivers Fleet</h2>
                        <span className="online-drivers-pill">{onlineDriversCount} Online</span>
                    </div>

                    <div className="drivers-cards-grid">
                        {processedDrivers.map((driver) => (
                            <div className="driver-fleet-card" key={driver.driverId}>
                                <div className="driver-card-top">
                                    <div className="driver-avatar-block">
                                        <Truck size={18} color="#0284c7" />
                                        <strong>{driver.driverName || driver.driverId}</strong>
                                    </div>
                                    <span className={`driver-status-badge ${driver.status.toLowerCase()}`}>
                                        {driver.status}
                                    </span>
                                </div>

                                <div className="driver-pos-info">
                                    <span>GPS: {typeof driver.latitude === "number" ? `${driver.latitude.toFixed(4)}, ${driver.longitude.toFixed(4)}` : "Unavailable"}</span>
                                    <span>Last Seen: {driver.lastSeenSeconds !== null ? `${driver.lastSeenSeconds}s ago` : "N/A"}</span>
                                </div>

                                <button
                                    className="btn-inspect-route"
                                    onClick={() => handleInspectDriverRoute(driver)}
                                >
                                    <Navigation size={15} /> Inspect Driver Route
                                </button>
                            </div>
                        ))}
                    </div>
                </section>
            </main>

            {/* FIXED BOTTOM NAVIGATION */}
            <nav className="admin-bottom-nav">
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
                        const el = document.getElementById("admin-map");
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
                        const el = document.getElementById("admin-drivers");
                        if (el) el.scrollIntoView({ behavior: "smooth" });
                    }}
                >
                    <Truck size={20} />
                    <span>Drivers</span>
                </button>

                <button
                    className={`nav-item ${mobileTab === "verify" ? "active" : ""}`}
                    onClick={() => {
                        setMobileTab("verify");
                        const el = document.getElementById("admin-verify");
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
