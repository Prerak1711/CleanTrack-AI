import React, { useMemo, useState, useEffect, useCallback } from "react";
import { useTranslation } from "react-i18next";
import {
    ArrowLeft,
    Truck,
    MapPin,
    CheckCircle,
    Clock,
    AlertTriangle,
    Navigation,
    Camera,
    Target,
    Package,
    RefreshCw,
    Play,
    Compass,
    Radio,
    LayoutDashboard,
    ListTodo,
    Map as MapIcon,
    Bell,
    User,
    Check,
    Menu,
    X,
    Home as HomeIcon,
} from "lucide-react";

import {
    getAllReports,
    asyncFetchAllReports,
    markReportCollected,
    asyncMarkReportCollected,
} from "../utils/reportStorage";

import {
    saveDriverLocation,
    getDriverStatus,
    asyncUpdateDriverLocation,
    asyncSetDriverOffline,
} from "../utils/driverLocationStorage";

import CollectionMap from "../components/CollectionMap";
import ThemeToggle from "../components/ThemeToggle";
import "./DriverDashboard.css";

import { useAuth } from "../context/AuthContext";
import { supabase } from "../services/supabase";

function DriverDashboard({ onBack = () => {} }) {
    const { t } = useTranslation();
    const { currentUser, logout } = useAuth();

    const driverId =
        currentUser?.uid ||
        currentUser?.email ||
        "driver-1";

    const driverName =
        currentUser?.displayName ||
        currentUser?.name ||
        currentUser?.email?.split("@")[0] ||
        "Driver";

    const [reports, setReports] = useState(() => {
        try {
            return getAllReports();
        } catch (error) {
            console.error("Failed to load cached reports:", error);
            return [];
        }
    });

    const [selectedReport, setSelectedReport] = useState(null);
    const [isRefreshingReports, setIsRefreshingReports] = useState(false);
    const [mobileTab, setMobileTab] = useState("home");
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
    const [taskFilter, setTaskFilter] = useState("pending");

    const [driverLocation, setDriverLocation] = useState(null);
    const [driverStatus, setDriverStatus] = useState("Online");
    const [isLocating, setIsLocating] = useState(true);
    const [gpsError, setGpsError] = useState(null);

    const [routeData, setRouteData] = useState({
        stops: [],
        distanceKm: "0.0",
        durationMin: 0,
        isCalculated: false,
        coordinates: [],
        error: null,
    });

    const [isCalculatingRoute, setIsCalculatingRoute] = useState(false);

    // Synchronize reports authoritatively
    const syncReports = useCallback(async () => {
        try {
            const latestReports = await asyncFetchAllReports();
            if (Array.isArray(latestReports)) {
                setReports(latestReports);
            }
        } catch (error) {
            console.error("DRIVER DASHBOARD: Failed to synchronize reports:", error);
        }
    }, []);

    // Initial load + Realtime + Polling
    useEffect(() => {
        let isMounted = true;
        let realtimeChannel = null;

        const initialSync = async () => {
            if (isMounted) await syncReports();
        };
        initialSync();

        const handleStorageChange = () => syncReports();
        window.addEventListener("storage", handleStorageChange);
        window.addEventListener("cleantrack_reports_updated", handleStorageChange);

        if (supabase) {
            try {
                realtimeChannel = supabase
                    .channel("driver-reports-realtime")
                    .on(
                        "postgres_changes",
                        { event: "*", schema: "public", table: "reports" },
                        () => syncReports()
                    )
                    .subscribe();
            } catch (err) {
                console.warn("Supabase realtime subscription failed:", err);
            }
        }

        const intervalId = setInterval(() => syncReports(), 5000);

        return () => {
            isMounted = false;
            window.removeEventListener("storage", handleStorageChange);
            window.removeEventListener("cleantrack_reports_updated", handleStorageChange);
            if (realtimeChannel && supabase) supabase.removeChannel(realtimeChannel);
            clearInterval(intervalId);
        };
    }, [syncReports]);

    // Live continuous GPS tracking & periodic backend heartbeat
    useEffect(() => {
        let isMounted = true;
        let watchId = null;
        let lastReportedPos = null;

        if (!("geolocation" in navigator)) {
            setGpsError("GPS is not supported on this browser/device.");
            setIsLocating(false);
            setDriverStatus("Offline");
            return;
        }

        const sendHeartbeat = (loc) => {
            if (!loc) return;
            asyncUpdateDriverLocation(loc.driverId, {
                latitude: loc.latitude,
                longitude: loc.longitude,
                accuracy: loc.accuracy,
                heading: loc.heading,
                speed: loc.speed,
                status: "Online",
            }).catch((err) => {
                console.warn("Driver location heartbeat warning:", err);
            });
        };

        const handlePositionSuccess = (pos) => {
            if (!isMounted) return;
            const updated = {
                driverId,
                driverName,
                latitude: pos.coords.latitude,
                longitude: pos.coords.longitude,
                accuracy: pos.coords.accuracy,
                heading: pos.coords.heading,
                speed: pos.coords.speed,
                status: "Online",
                updatedAt: new Date().toISOString(),
            };

            setDriverLocation(updated);
            setDriverStatus("Online");
            setIsLocating(false);
            setGpsError(null);
            saveDriverLocation(updated);
            lastReportedPos = updated;
            sendHeartbeat(updated);
        };

        const handlePositionError = (err) => {
            if (!isMounted) return;
            console.warn("Driver geolocation warning:", err.message);
            setIsLocating(false);
            setDriverStatus("Online");
        };

        watchId = navigator.geolocation.watchPosition(
            handlePositionSuccess,
            handlePositionError,
            { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 }
        );

        const heartbeatInterval = setInterval(() => {
            if (lastReportedPos) {
                sendHeartbeat(lastReportedPos);
            }
        }, 15000);

        return () => {
            isMounted = false;
            if (watchId !== null) navigator.geolocation.clearWatch(watchId);
            clearInterval(heartbeatInterval);
            asyncSetDriverOffline(driverId).catch(() => {});
        };
    }, [driverId, driverName]);

    // Filter reports
    const pendingReports = useMemo(() => {
        return reports.filter(
            (r) => r && r.status !== "collected" && r.status !== "verified"
        );
    }, [reports]);

    const collectedReports = useMemo(() => {
        return reports.filter((r) => r && r.status === "collected");
    }, [reports]);

    const verifiedReports = useMemo(() => {
        return reports.filter(
            (r) => r && (r.verificationStatus === "verified" || r.status === "verified")
        );
    }, [reports]);

    const todayReports = useMemo(() => {
        const todayStr = new Date().toISOString().slice(0, 10);
        return reports.filter((r) => r && (r.createdAt || "").startsWith(todayStr));
    }, [reports]);

    const highCount = useMemo(
        () => pendingReports.filter((r) => r.severity === "High").length,
        [pendingReports]
    );
    const mediumCount = useMemo(
        () => pendingReports.filter((r) => r.severity === "Medium").length,
        [pendingReports]
    );
    const lowCount = useMemo(
        () => pendingReports.filter((r) => r.severity !== "High" && r.severity !== "Medium").length,
        [pendingReports]
    );

    const totalPoints = useMemo(() => {
        return reports.reduce((sum, r) => sum + (r.cleanPoints || 0), 0);
    }, [reports]);

    const displayedReports = useMemo(() => {
        if (taskFilter === "today") return todayReports;
        if (taskFilter === "collected") return collectedReports;
        if (taskFilter === "all") return reports;
        return pendingReports;
    }, [taskFilter, pendingReports, todayReports, collectedReports, reports]);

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

    // Calculate AI Road Route
    const handleCalculateRoute = async () => {
        if (!driverLocation) {
            alert("Waiting for GPS position. Please ensure location is enabled.");
            return;
        }

        const validPending = pendingReports.filter(
            (r) =>
                typeof r?.location?.latitude === "number" &&
                typeof r?.location?.longitude === "number"
        );

        if (validPending.length === 0) {
            alert("No pending collection sites with valid GPS coordinates.");
            return;
        }

        setIsCalculatingRoute(true);
        setRouteData((prev) => ({ ...prev, error: null }));

        const unvisited = [...validPending];
        const orderedStops = [];
        let currentPos = {
            latitude: driverLocation.latitude,
            longitude: driverLocation.longitude,
        };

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
                const weight = rep.severity === "High" ? 10 : rep.severity === "Medium" ? 3 : 1;
                const score = dist / weight;

                if (score < bestScore) {
                    bestScore = score;
                    bestIndex = i;
                }
            }

            const nextStop = unvisited.splice(bestIndex, 1)[0];
            orderedStops.push(nextStop);
            currentPos = {
                latitude: nextStop.location.latitude,
                longitude: nextStop.location.longitude,
            };
        }

        const waypoints = [`${driverLocation.longitude},${driverLocation.latitude}`];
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
                const coordinates = bestRoute.geometry.coordinates.map((coord) => [
                    coord[1],
                    coord[0],
                ]);
                const distanceKm = (bestRoute.distance / 1000).toFixed(1);
                const durationMin = Math.ceil(bestRoute.duration / 60);

                setRouteData({
                    stops: orderedStops,
                    distanceKm,
                    durationMin,
                    isCalculated: true,
                    coordinates,
                    error: null,
                });
            } else {
                throw new Error("OSRM routing returned non-Ok code.");
            }
        } catch (error) {
            console.warn("OSRM routing fallback to straight-line:", error);
            const straightCoords = [
                [driverLocation.latitude, driverLocation.longitude],
                ...orderedStops.map((s) => [s.location.latitude, s.location.longitude]),
            ];

            let estDist = 0;
            for (let i = 0; i < straightCoords.length - 1; i++) {
                estDist += getHaversineDistanceKm(
                    straightCoords[i][0],
                    straightCoords[i][1],
                    straightCoords[i + 1][0],
                    straightCoords[i + 1][1]
                );
            }

            setRouteData({
                stops: orderedStops,
                distanceKm: (estDist * 1.25).toFixed(1),
                durationMin: Math.ceil(estDist * 2.5),
                isCalculated: true,
                coordinates: straightCoords,
                error: "Network routing limited — straight-line approximation used.",
            });
        } finally {
            setIsCalculatingRoute(false);
        }
    };

    // Mark Report Collected
    const handleMarkCollected = async (reportId) => {
        try {
            await asyncMarkReportCollected(reportId);
            await syncReports();
            setSelectedReport(null);
        } catch (error) {
            console.error("Failed to mark report collected:", error);
            alert("Could not update this report. Please check your connection.");
        }
    };

    // Open Google Maps
    const openLocation = (report) => {
        const lat = report?.location?.latitude;
        const lng = report?.location?.longitude;
        if (typeof lat === "number" && typeof lng === "number") {
            const url = `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
            window.open(url, "_blank");
        } else {
            alert("No GPS coordinates recorded for this report.");
        }
    };

    // Formatters
    const formatTime = (dateStr) => {
        if (!dateStr) return "12:00 AM";
        try {
            return new Date(dateStr).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        } catch {
            return "12:00 AM";
        }
    };

    const getSeverityClass = (severity) => {
        switch (severity) {
            case "High": return "high";
            case "Medium": return "medium";
            default: return "low";
        }
    };

    const refreshReports = async () => {
        setIsRefreshingReports(true);
        try {
            await syncReports();
        } finally {
            setTimeout(() => setIsRefreshingReports(false), 500);
        }
    };

    return (
        <div className="driver-page">
            {/* HEADER */}
            <header className="driver-header">
                <div className="driver-header-left">
                    <button className="back-button" onClick={onBack} title={t("common.back", "Back")}>
                        <ArrowLeft size={18} />
                    </button>
                    <div className="driver-brand">
                        <div className="brand-badge">{t("common.appName", "CleanTrack")} AI</div>
                        <h1>{t("driver.portalTitle", "Driver Operations")}</h1>
                    </div>
                </div>

                <div className="driver-header-right">
                    <div className="desktop-header-controls">
                        <ThemeToggle variant="compact" />

                        <div className={`driver-live-status ${(driverStatus || "Offline").toLowerCase()}`}>
                            <span className="status-dot"></span>
                            {isLocating ? "Locating..." : driverStatus === "Online" ? "Online" : "Offline"}
                        </div>

                        <button
                            className="refresh-icon-btn"
                            onClick={refreshReports}
                            disabled={isRefreshingReports}
                            title="Refresh Data"
                        >
                            <RefreshCw size={16} className={isRefreshingReports ? "spin-icon" : ""} />
                        </button>

                        {currentUser && (
                            <button className="logout-pill-btn" onClick={logout} title="Logout">
                                Logout
                            </button>
                        )}
                    </div>

                    <div className="mobile-header-controls">
                        <ThemeToggle variant="compact" />
                        <button
                            className="hamburger-btn"
                            onClick={() => setMobileMenuOpen(true)}
                            aria-label="Open Menu"
                        >
                            <Menu size={20} />
                        </button>
                    </div>
                </div>
            </header>

            {/* MOBILE SLIDE-OUT MENU DRAWER */}
            {mobileMenuOpen && (
                <div className="mobile-menu-drawer-backdrop" onClick={() => setMobileMenuOpen(false)}>
                    <div className="mobile-menu-drawer" onClick={(e) => e.stopPropagation()}>
                        <div className="drawer-head">
                            <div className="driver-brand">
                                <div className="brand-badge">{t("common.appName", "CleanTrack")} AI</div>
                                <h2 style={{ fontSize: "16px", fontWeight: 800, color: "var(--ct-text-main)", margin: 0 }}>
                                    {t("driver.portalTitle", "Driver Operations")}
                                </h2>
                            </div>
                            <button className="drawer-close" onClick={() => setMobileMenuOpen(false)}>
                                <X size={20} />
                            </button>
                        </div>

                        <div className="drawer-body">
                            {/* Live Status Badge in Drawer */}
                            <div className={`driver-live-status ${(driverStatus || "Offline").toLowerCase()}`} style={{ width: "fit-content" }}>
                                <span className="status-dot"></span>
                                <span>{isLocating ? "Locating GPS..." : driverStatus === "Online" ? "GPS Live Tracking Active" : "GPS Tracking Offline"}</span>
                            </div>

                            <div className="drawer-nav-section">
                                <button
                                    className="drawer-link-item"
                                    onClick={() => {
                                        setMobileMenuOpen(false);
                                        onBack();
                                    }}
                                >
                                    <HomeIcon size={18} />
                                    <span>Home / Citizen Portal</span>
                                </button>

                                <button
                                    className="drawer-link-item"
                                    onClick={() => {
                                        setMobileMenuOpen(false);
                                        const el = document.getElementById("driver-requests");
                                        if (el) el.scrollIntoView({ behavior: "smooth" });
                                    }}
                                >
                                    <ListTodo size={18} />
                                    <span>Today's Tasks ({pendingReports.length})</span>
                                </button>

                                <button
                                    className="drawer-link-item"
                                    onClick={() => {
                                        setMobileMenuOpen(false);
                                        const el = document.getElementById("driver-map");
                                        if (el) el.scrollIntoView({ behavior: "smooth" });
                                    }}
                                >
                                    <MapIcon size={18} />
                                    <span>Interactive Route Map</span>
                                </button>

                                <button
                                    className="drawer-link-item"
                                    onClick={() => {
                                        setMobileMenuOpen(false);
                                        const el = document.getElementById("driver-route");
                                        if (el) el.scrollIntoView({ behavior: "smooth" });
                                    }}
                                >
                                    <Navigation size={18} />
                                    <span>AI Route Optimization</span>
                                </button>

                                <button
                                    className="drawer-link-item"
                                    onClick={() => {
                                        refreshReports();
                                    }}
                                >
                                    <RefreshCw size={18} className={isRefreshingReports ? "spin-icon" : ""} />
                                    <span>{isRefreshingReports ? "Refreshing..." : "Refresh Live Data"}</span>
                                </button>
                            </div>

                            <div className="drawer-divider-line" />

                            <div className="drawer-controls-section">
                                <ThemeToggle variant="drawer" />
                            </div>

                            {currentUser && (
                                <div className="drawer-footer-user">
                                    <div className="drawer-user-info">
                                        <strong>👤 {driverName}</strong>
                                        <span>{currentUser.email || "driver@cleantrack.org"}</span>
                                    </div>
                                    <button
                                        className="drawer-logout-action"
                                        onClick={() => {
                                            setMobileMenuOpen(false);
                                            logout();
                                        }}
                                    >
                                        🚪 {t("common.logout", "Logout")}
                                    </button>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* MAIN CONTENT CONTAINER */}
            <main className="driver-main-container">
                {/* 1. MAP SECTION */}
                <section className="driver-map-section" id="driver-map">
                    <div className="map-control-bar">
                        <div className="live-location-badge">
                            <span className="pulsing-green-dot"></span>
                            {t("driver.liveLocation", "Live Location Tracking")}
                        </div>
                        <button
                            className="view-map-btn"
                            onClick={() => {
                                const el = document.getElementById("driver-map");
                                if (el) el.scrollIntoView({ behavior: "smooth" });
                            }}
                        >
                            <MapIcon size={14} />
                            {t("driver.viewFullMap", "View Full Map")}
                        </button>
                    </div>

                    {gpsError && (
                        <div className="gps-error-alert">
                            <Compass size={15} />
                            <span>{gpsError}</span>
                        </div>
                    )}

                    <CollectionMap
                        reports={pendingReports}
                        driverLocation={driverLocation}
                        selectedReportId={selectedReport?.id}
                        onSelectReport={(report) => setSelectedReport(report)}
                        routeCoordinates={routeData.coordinates}
                        routeStops={routeData.stops}
                        height="clamp(270px, 36vh, 440px)"
                    />
                </section>

                {/* 2. OPTIMIZED ROUTE CARD */}
                <section className="driver-route-card" id="driver-route">
                    <div className="route-text-content">
                        <h3>{t("driver.optimizedRoute", "AI Route Optimization")}</h3>
                        <p>
                            {t("driver.optimizedRouteDesc", "Auto-calculates the fastest turn-by-turn road route across all high & medium priority waste spots.")}
                        </p>
                    </div>

                    {routeData.isCalculated && (
                        <div className="route-stats-pill">
                            <strong>{routeData.stops.length}</strong> {t("driver.stops", "Stops")} •{" "}
                            <strong>{routeData.distanceKm} km</strong> • ~
                            <strong>{routeData.durationMin} {t("driver.min", "min")}</strong>
                        </div>
                    )}

                    <button
                        className="start-route-cta"
                        onClick={handleCalculateRoute}
                        disabled={isCalculatingRoute || pendingReports.length === 0}
                    >
                        {isCalculatingRoute ? (
                            <>
                                <RefreshCw size={18} className="spin-icon" />
                                {t("driver.calculatingRoute", "Calculating Route...")}
                            </>
                        ) : (
                            <>
                                <Play size={18} fill="currentColor" />
                                {t("driver.startRoute", "Start Optimized Route")}
                            </>
                        )}
                    </button>

                    {routeData.stops.length > 0 && (
                        <div className="route-chips-row">
                            <span className="chips-heading">{t("driver.collectionSequence", "Collection Sequence")}:</span>
                            <div className="chips-horizontal-scroll">
                                {routeData.stops.map((stop, index) => (
                                    <div
                                        key={stop.id || index}
                                        className={`stop-chip ${getSeverityClass(stop.severity)} ${
                                            selectedReport?.id === stop.id ? "active" : ""
                                        }`}
                                        onClick={() => setSelectedReport(stop)}
                                    >
                                        <span className="chip-index">#{index + 1}</span>
                                        <span className="chip-id">{stop.id}</span>
                                        <span className="chip-category">— {t(`categories.${stop.category}`, stop.category || "Waste")}</span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </section>

                {/* 3. QUICK OVERVIEW STATS (INTERACTIVE FILTERS) */}
                <section className="driver-kpi-section" id="driver-overview">
                    <button
                        type="button"
                        className={`kpi-card ${taskFilter === "pending" ? "active" : ""}`}
                        onClick={() => {
                            setTaskFilter("pending");
                            const el = document.getElementById("driver-tasks");
                            if (el) el.scrollIntoView({ behavior: "smooth" });
                        }}
                    >
                        <span className="kpi-title">{t("status.pending", "Pending Verification")}</span>
                        <strong className="kpi-count orange">{pendingReports.length}</strong>
                    </button>
                    <button
                        type="button"
                        className={`kpi-card ${taskFilter === "today" ? "active" : ""}`}
                        onClick={() => {
                            setTaskFilter("today");
                            const el = document.getElementById("driver-tasks");
                            if (el) el.scrollIntoView({ behavior: "smooth" });
                        }}
                    >
                        <span className="kpi-title">{t("driver.todays", "Today's Tasks")}</span>
                        <strong className="kpi-count blue">{todayReports.length}</strong>
                    </button>
                    <button
                        type="button"
                        className={`kpi-card ${taskFilter === "collected" ? "active" : ""}`}
                        onClick={() => {
                            setTaskFilter("collected");
                            const el = document.getElementById("driver-tasks");
                            if (el) el.scrollIntoView({ behavior: "smooth" });
                        }}
                    >
                        <span className="kpi-title">{t("status.collected", "Waste Collected")}</span>
                        <strong className="kpi-count green">{collectedReports.length}</strong>
                    </button>
                    <button
                        type="button"
                        className={`kpi-card ${taskFilter === "all" ? "active" : ""}`}
                        onClick={() => {
                            setTaskFilter("all");
                            const el = document.getElementById("driver-tasks");
                            if (el) el.scrollIntoView({ behavior: "smooth" });
                        }}
                    >
                        <span className="kpi-title">{t("common.cleanPoints", "CleanPoints")}</span>
                        <strong className="kpi-count purple">{totalPoints}</strong>
                    </button>
                </section>

                {/* 4. COLLECTION REQUESTS LIST */}
                <section className="driver-requests-section" id="driver-tasks">
                    <div className="section-header-row">
                        <h2>
                            {taskFilter === "today" ? "Today's Tasks" : taskFilter === "collected" ? "Collected Waste Logs" : taskFilter === "all" ? "All Municipal Reports" : t("driver.collectionRequests", "Collection Requests")}
                        </h2>
                        <span className="pending-badge">
                            {displayedReports.length} {taskFilter === "collected" ? "Collected" : taskFilter === "today" ? "Today" : t("status.pending", "Pending")}
                        </span>
                    </div>

                    {displayedReports.length === 0 ? (
                        <div className="empty-requests-card">
                            <CheckCircle size={46} color="#16a34a" />
                            <h3>{t("driver.allClear", "All Clear!")}</h3>
                            <p>{taskFilter === "collected" ? "No waste marked as collected yet." : t("driver.noPending", "No pending waste pickups in your area.")}</p>
                            <button
                                className="empty-refresh-btn"
                                onClick={refreshReports}
                                disabled={isRefreshingReports}
                            >
                                <RefreshCw size={15} className={isRefreshingReports ? "spin-icon" : ""} />
                                {t("driver.checkForNew", "Check for New Reports")}
                            </button>
                        </div>
                    ) : (
                        <div className="requests-cards-stack">
                            {displayedReports.map((report, index) => (
                                <article className="driver-request-card" key={report.id || index}>
                                    {/* TOP ROW: CATEGORY, TIME, ID, SEVERITY */}
                                    <div className="card-header-bar">
                                        <div className="card-category-group">
                                            <span className="waste-category-icon">🗑️</span>
                                            <div className="category-meta-block">
                                                <h3 className="waste-category-name">
                                                    {t(`categories.${report.category}`, report.category || "No waste detected")}
                                                </h3>
                                                <span className="report-id-text">{report.id}</span>
                                            </div>
                                        </div>

                                        <div className="card-badges-group">
                                            <span className="time-badge">
                                                <Clock size={12} />
                                                {formatTime(report.createdAt)}
                                            </span>
                                            <span
                                                className={`severity-badge ${getSeverityClass(
                                                    report.severity
                                                )}`}
                                            >
                                                {t(`status.${report.severity?.toLowerCase() || "low"}`, report.severity || "Low").toUpperCase()} {t("driver.priority", "Priority")}
                                            </span>
                                        </div>
                                    </div>

                                    {/* CITIZEN PHOTO */}
                                    {report.image && (
                                        <div className="card-photo-container">
                                            <img
                                                src={report.image}
                                                alt={report.category || "Waste site"}
                                                loading="lazy"
                                            />
                                            <span className="photo-tag">
                                                <Camera size={12} /> {t("driver.citizenPhoto", "Citizen Photo")}
                                            </span>
                                        </div>
                                    )}

                                    {/* GPS LOCATION BLOCK */}
                                    <div className="gps-location-card">
                                        <span className="gps-card-label">
                                            <MapPin size={14} /> {t("reportWaste.locationSection", "GPS Location")}
                                        </span>
                                        <strong className="gps-card-coordinates">
                                            {typeof report.location?.latitude === "number"
                                                ? report.location.latitude.toFixed(6)
                                                : "N/A"}
                                            ,{" "}
                                            {typeof report.location?.longitude === "number"
                                                ? report.location.longitude.toFixed(6)
                                                : "N/A"}
                                            {report.location?.accuracy
                                                ? ` (±${Math.round(report.location.accuracy)} m)`
                                                : ""}
                                        </strong>
                                    </div>

                                    {/* 2-COLUMN METADATA GRID */}
                                    <div className="meta-two-column-grid">
                                        <div className="meta-cell">
                                            <span className="meta-label">{t("driver.wasteCategory", "Waste Category")}</span>
                                            <strong className="meta-val">
                                                {t(`categories.${report.category}`, report.category || "No waste detected")}
                                            </strong>
                                        </div>
                                        <div className="meta-cell">
                                            <span className="meta-label">{t("reportWaste.confidenceScore", "Confidence Score")}</span>
                                            <strong className="meta-val">
                                                {Math.round((report.confidence || 0) * 100)}%
                                            </strong>
                                        </div>
                                        <div className="meta-cell">
                                            <span className="meta-label">{t("reportWaste.detectedObjects", "Detected Objects")}</span>
                                            <strong className="meta-val">
                                                {report.objectCount ?? 0}
                                            </strong>
                                        </div>
                                        <div className="meta-cell">
                                            <span className="meta-label">{t("myReports.status", "Status")}</span>
                                            <strong className="meta-val capitalize">
                                                {t(`status.${report.status || "pending"}`, report.status || "Pending")}
                                            </strong>
                                        </div>
                                    </div>

                                    {/* ACTION BUTTONS */}
                                    <div className="card-actions-group">
                                        <button
                                            className="btn-open-maps"
                                            onClick={() => openLocation(report)}
                                        >
                                            <Navigation size={16} />
                                            {t("driver.openInMaps", "Open in Maps")}
                                        </button>

                                        {report.status === "collected" ? (
                                            <div className="collected-badge-pill">
                                                <Check size={16} />
                                                {t("status.collected", "Collected")}
                                            </div>
                                        ) : (
                                            <button
                                                className="btn-mark-collected"
                                                onClick={() => handleMarkCollected(report.id)}
                                            >
                                                <CheckCircle size={16} />
                                                {t("driver.markCollected", "Mark as Collected")}
                                            </button>
                                        )}
                                    </div>
                                </article>
                            ))}
                        </div>
                    )}
                </section>
            </main>

            {/* FIXED BOTTOM NAVIGATION */}
            <nav className="driver-bottom-nav">
                <button
                    className={`bottom-nav-item ${mobileTab === "home" ? "active" : ""}`}
                    onClick={() => {
                        setMobileTab("home");
                        window.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                >
                    <LayoutDashboard size={20} />
                    <span>{t("driver.navHome", "Home")}</span>
                </button>

                <button
                    className={`bottom-nav-item ${mobileTab === "tasks" ? "active" : ""}`}
                    onClick={() => {
                        setMobileTab("tasks");
                        const el = document.getElementById("driver-tasks");
                        if (el) el.scrollIntoView({ behavior: "smooth" });
                    }}
                >
                    <ListTodo size={20} />
                    <span>{t("driver.navTasks", "Tasks")}</span>
                </button>

                <button
                    className={`bottom-nav-item ${mobileTab === "map" ? "active" : ""}`}
                    onClick={() => {
                        setMobileTab("map");
                        const el = document.getElementById("driver-map");
                        if (el) el.scrollIntoView({ behavior: "smooth" });
                    }}
                >
                    <MapIcon size={20} />
                    <span>{t("driver.navMap", "Map")}</span>
                </button>

                <button
                    className={`bottom-nav-item ${mobileTab === "route" ? "active" : ""}`}
                    onClick={() => {
                        setMobileTab("route");
                        const el = document.getElementById("driver-route");
                        if (el) el.scrollIntoView({ behavior: "smooth" });
                    }}
                >
                    <Navigation size={20} />
                    <span>{t("driver.navRoute", "Route")}</span>
                </button>
            </nav>
        </div>
    );
}

export default DriverDashboard;