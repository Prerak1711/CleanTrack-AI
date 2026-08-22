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
    Flame,
    Shield,
    Sparkles,
    Eye,
    CheckCheck,
    Search,
    AlertOctagon,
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

import {
    calculateDumpingHotspots,
    generateDemoHotspotReports,
    DEFAULT_RADIUS_METERS,
} from "../utils/patternDetector";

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

    // Hotspot pattern detector states for municipal operations
    const [isDemoMode, setIsDemoMode] = useState(false);
    const [selectedHotspot, setSelectedHotspot] = useState(null);
    const [selectedHotspotId, setSelectedHotspotId] = useState(null);
    const [municipalActionNotice, setMunicipalActionNotice] = useState(null);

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

    // Effective reports (includes demo dataset if demo mode is enabled)
    const effectiveReports = useMemo(() => {
        if (isDemoMode) {
            return [...generateDemoHotspotReports(), ...reports];
        }
        return reports;
    }, [isDemoMode, reports]);

    // Hotspot Pattern Analysis for Municipal Dashboard
    const hotspotsAnalysis = useMemo(() => {
        return calculateDumpingHotspots(effectiveReports, {
            radiusMeters: DEFAULT_RADIUS_METERS,
            minReports: 2,
        });
    }, [effectiveReports]);

    const hotspotsList = hotspotsAnalysis.hotspots || [];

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

    const displayedReports = useMemo(() => {
        if (taskFilter === "pending") return pendingReports;
        if (taskFilter === "collected") return collectedReports;
        if (taskFilter === "verified") return verifiedReports;
        return reports;
    }, [taskFilter, reports, pendingReports, collectedReports, verifiedReports]);

    // Refresh reports manually
    const refreshReports = async () => {
        setIsRefreshingReports(true);
        try {
            await syncReports();
        } finally {
            setTimeout(() => setIsRefreshingReports(false), 500);
        }
    };

    // Calculate straight-line distance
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

    // Calculate smart road route using OSRM
    const handleCalculateRoute = async () => {
        const validPending = pendingReports.filter(
            (r) =>
                typeof r?.location?.latitude === "number" &&
                typeof r?.location?.longitude === "number"
        );

        if (validPending.length === 0) {
            alert(t("driver.noPendingReports", "No pending waste reports to route!"));
            return;
        }

        const startPos = driverLocation || {
            latitude: 23.0225,
            longitude: 72.5714,
        };

        setIsCalculatingRoute(true);

        const unvisited = [...validPending];
        const orderedStops = [];
        let currentPos = { ...startPos };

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
                const weight =
                    rep.severity === "High" ? 10 : rep.severity === "Medium" ? 3 : 1;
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

        const waypoints = [`${startPos.longitude},${startPos.latitude}`];
        orderedStops.forEach((stop) => {
            waypoints.push(
                `${stop.location.longitude},${stop.location.latitude}`
            );
        });

        const osrmUrl = `https://router.project-osrm.org/route/v1/driving/${waypoints.join(
            ";"
        )}?overview=full&geometries=geojson`;

        try {
            const res = await fetch(osrmUrl);
            const data = await res.json();

            if (data.code === "Ok" && data.routes && data.routes[0]) {
                const bestRoute = data.routes[0];
                const coordinates = bestRoute.geometry.coordinates.map(
                    (coord) => [coord[1], coord[0]]
                );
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
                throw new Error("OSRM routing returned invalid format");
            }
        } catch (err) {
            console.warn("OSRM Route calculation fallback:", err);
            const straightLineCoordinates = [
                [startPos.latitude, startPos.longitude],
                ...orderedStops.map((s) => [
                    s.location.latitude,
                    s.location.longitude,
                ]),
            ];

            setRouteData({
                stops: orderedStops,
                distanceKm: (orderedStops.length * 1.5).toFixed(1),
                durationMin: orderedStops.length * 4,
                isCalculated: true,
                coordinates: straightLineCoordinates,
                error: null,
            });
        } finally {
            setIsCalculatingRoute(false);
        }
    };

    // Mark single report collected
    const handleCollectReport = async (reportId) => {
        markReportCollected(reportId, driverId);
        setReports(getAllReports());

        if (routeData.stops.some((s) => s.id === reportId)) {
            setRouteData((prev) => ({
                ...prev,
                stops: prev.stops.filter((s) => s.id !== reportId),
            }));
        }

        try {
            await asyncMarkReportCollected(reportId, driverId);
            setReports(getAllReports());
        } catch (err) {
            console.warn("Report collection sync warning:", err);
        }
    };

    const handleAssignHotspotVerification = (hotspot) => {
        setMunicipalActionNotice(`📋 Hotspot ${hotspot.id} (${hotspot.dominant_category}) assigned for immediate verification & inspection.`);
        setTimeout(() => setMunicipalActionNotice(null), 6000);
    };

    const formatDateTime = (dateStr) => {
        if (!dateStr) return "N/A";
        const d = new Date(dateStr);
        if (isNaN(d.getTime())) return String(dateStr);
        return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    };

    const getSeverityClass = (severity) => {
        switch (severity) {
            case "High":
                return "high";
            case "Medium":
                return "medium";
            default:
                return "low";
        }
    };

    return (
        <div className="driver-page">
            {/* HEADER */}
            <header className="driver-header">
                <div className="driver-header-left">
                    <button
                        className="back-button"
                        onClick={onBack}
                        title={t("common.back", "Back")}
                    >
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
                            <span>{isLocating ? "Locating GPS..." : driverStatus === "Online" ? "GPS Live" : "Offline"}</span>
                        </div>

                        <button
                            className="refresh-icon-btn"
                            onClick={refreshReports}
                            disabled={isRefreshingReports}
                            title="Refresh Reports"
                        >
                            <RefreshCw
                                size={16}
                                className={isRefreshingReports ? "spin-icon" : ""}
                            />
                        </button>

                        {currentUser && (
                            <button
                                className="logout-pill-btn"
                                onClick={logout}
                                title="Logout"
                            >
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
                                        const el = document.getElementById("driver-hotspots");
                                        if (el) el.scrollIntoView({ behavior: "smooth" });
                                    }}
                                >
                                    <Flame size={18} />
                                    <span>Dumping Hotspots ({hotspotsList.length})</span>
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

            {/* MUNICIPAL ACTION TOAST */}
            {municipalActionNotice && (
                <div className="hotspot-dispatch-toast">
                    <CheckCircle size={18} />
                    <span>{municipalActionNotice}</span>
                    <button onClick={() => setMunicipalActionNotice(null)} className="toast-close-btn">
                        <X size={14} />
                    </button>
                </div>
            )}

            {/* MAIN CONTENT CONTAINER */}
            <main className="driver-main-container">
                {/* 1. MAP SECTION WITH HOTSPOTS LAYER */}
                <section className="driver-map-section" id="driver-map">
                    <div className="map-control-bar">
                        <div className="live-location-badge">
                            <span className="pulsing-green-dot"></span>
                            {t("driver.liveLocation", "Live Location Tracking & Hotspots")}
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
                        hotspots={hotspotsList}
                        selectedReportId={selectedReport?.id}
                        selectedHotspotId={selectedHotspotId}
                        onSelectReport={(report) => setSelectedReport(report)}
                        onSelectHotspot={(hotspot) => {
                            setSelectedHotspot(hotspot);
                            setSelectedHotspotId(hotspot.id);
                        }}
                        onInspectHotspotReports={(hotspot) => setSelectedHotspot(hotspot)}
                        onCreateInspectionTask={(hotspot) => handleAssignHotspotVerification(hotspot)}
                        routeCoordinates={routeData.coordinates}
                        routeStops={routeData.stops}
                        height="clamp(280px, 38vh, 460px)"
                    />
                </section>

                {/* =========================================================================
                    2. MUNICIPAL ILLEGAL DUMPING RECURRING HOTSPOTS SECTION
                ========================================================================= */}
                <section className="municipal-hotspots-section" id="driver-hotspots">
                    <div className="section-title-row">
                        <div className="title-left-group">
                            <div className="hotspot-badge-tag-orange">
                                <Flame size={14} />
                                <span>Recurring Waste Hotspots</span>
                            </div>
                            <h2>High-Risk Illegal Dumping Areas</h2>
                            <p>
                                Analytical clusters requiring municipal inspection and verification.
                            </p>
                        </div>

                        <div className="demo-toggle-wrap-small">
                            <label className="demo-toggle-label-small">
                                <span>🧪 Demo</span>
                                <input
                                    type="checkbox"
                                    checked={isDemoMode}
                                    onChange={(e) => setIsDemoMode(e.target.checked)}
                                />
                            </label>
                        </div>
                    </div>

                    {hotspotsList.length === 0 ? (
                        <div className="empty-hotspot-card-municipal">
                            <Shield size={32} color="#16a34a" />
                            <h4>No Recurring Dumping Hotspots Active</h4>
                            <p>All current waste reports are isolated incidents.</p>
                        </div>
                    ) : (
                        <div className="municipal-hotspots-stack">
                            {hotspotsList.map((hotspot) => {
                                const isHigh = hotspot.risk_level === "HIGH";

                                return (
                                    <div
                                        key={hotspot.id}
                                        className={`municipal-hotspot-card ${isHigh ? "high-priority" : "medium-priority"}`}
                                    >
                                        <div className="m-hotspot-header">
                                            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                                                <span className={`m-risk-badge ${hotspot.risk_level.toLowerCase()}`}>
                                                    {isHigh ? "🚨 HIGH RISK" : "⚠️ MEDIUM RISK"}
                                                </span>
                                                <strong style={{ fontSize: "14px", color: "var(--ct-text-main)" }}>
                                                    {hotspot.dominant_category}
                                                </strong>
                                            </div>
                                            <span className="m-score-tag">Score: {hotspot.risk_score}/100</span>
                                        </div>

                                        {hotspot.has_medical_waste && (
                                            <div className="m-medical-alert-line">
                                                ☣️ <strong>Priority Biohazard:</strong> Repeated medical waste / sharps dumped in this sector.
                                            </div>
                                        )}

                                        <div className="m-hotspot-body-grid">
                                            <div>
                                                <span className="m-sub-label">Location:</span>
                                                <strong className="m-sub-val font-mono">{hotspot.latitude.toFixed(4)}, {hotspot.longitude.toFixed(4)}</strong>
                                            </div>
                                            <div>
                                                <span className="m-sub-label">Reports:</span>
                                                <strong className="m-sub-val">{hotspot.report_count} across {hotspot.unique_dates} dates</strong>
                                            </div>
                                            <div>
                                                <span className="m-sub-label">Pattern:</span>
                                                <span className="m-sub-val">{hotspot.pattern}</span>
                                            </div>
                                        </div>

                                        <div className="m-recommended-action-box">
                                            <strong>Recommended Action:</strong> {hotspot.recommended_action}
                                        </div>

                                        <div className="m-hotspot-actions">
                                            <button
                                                className="btn-m-view-map"
                                                onClick={() => {
                                                    setSelectedHotspotId(hotspot.id);
                                                    const el = document.getElementById("driver-map");
                                                    if (el) el.scrollIntoView({ behavior: "smooth" });
                                                }}
                                            >
                                                <MapPin size={14} /> View on Map
                                            </button>

                                            <button
                                                className="btn-m-assign"
                                                onClick={() => handleAssignHotspotVerification(hotspot)}
                                            >
                                                <CheckCircle size={14} /> Assign for Verification
                                            </button>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </section>

                {/* 3. OPTIMIZED ROUTE CARD */}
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
                                        onClick={() => {
                                            setSelectedReport(stop);
                                            const el = document.getElementById("driver-map");
                                            if (el) el.scrollIntoView({ behavior: "smooth" });
                                        }}
                                    >
                                        <span className="stop-index-circle">
                                            #{index + 1}
                                        </span>
                                        <div className="stop-chip-info">
                                            <strong>{stop.category || "Waste"}</strong>
                                            <span>
                                                {typeof stop.location?.latitude === "number"
                                                    ? `${stop.location.latitude.toFixed(4)}, ${stop.location.longitude.toFixed(4)}`
                                                    : "GPS"}
                                            </span>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </section>

                {/* 4. TODAY'S COLLECTION REQUESTS */}
                <section className="driver-requests-section" id="driver-requests">
                    <div className="section-title-row">
                        <div>
                            <h2>{t("driver.todaysTasks", "Today's Collection Tasks")}</h2>
                        </div>
                        <div className="filter-pill-group">
                            <button
                                className={`task-filter-pill ${taskFilter === "pending" ? "active" : ""}`}
                                onClick={() => setTaskFilter("pending")}
                            >
                                <span>{t("driver.filterPending", "Pending")}</span>
                                <span className="pill-badge">{pendingReports.length}</span>
                            </button>
                            <button
                                className={`task-filter-pill ${taskFilter === "collected" ? "active" : ""}`}
                                onClick={() => setTaskFilter("collected")}
                            >
                                <span>{t("driver.filterCollected", "Collected")}</span>
                                <span className="pill-badge">{collectedReports.length}</span>
                            </button>
                            <button
                                className={`task-filter-pill ${taskFilter === "verified" ? "active" : ""}`}
                                onClick={() => setTaskFilter("verified")}
                            >
                                <span>{t("driver.filterVerified", "Verified")}</span>
                                <span className="pill-badge">{verifiedReports.length}</span>
                            </button>
                        </div>
                    </div>

                    {displayedReports.length === 0 ? (
                        <div className="empty-requests-card">
                            <CheckCircle size={44} color="#16a34a" />
                            <h3>{t("driver.allClear", "All Clear!")}</h3>
                            <p>{t("driver.allClearDesc", "No waste collection reports in this queue.")}</p>
                        </div>
                    ) : (
                        <div className="driver-reports-list">
                            {displayedReports.map((report) => {
                                const isCollected = report.status === "collected";
                                const isVerified =
                                    report.verificationStatus === "verified" ||
                                    report.status === "verified";

                                return (
                                    <div
                                        key={report.id}
                                        className={`driver-report-card ${
                                            isVerified
                                                ? "is-verified"
                                                : isCollected
                                                ? "is-collected"
                                                : "is-pending"
                                        }`}
                                    >
                                        <div className="driver-card-header">
                                            <span className={`status-badge-chip ${report.status}`}>
                                                {isVerified
                                                    ? `✓ ${t("status.verified", "Verified")}`
                                                    : isCollected
                                                    ? `🚛 ${t("status.collected", "Collected")}`
                                                    : `⏳ ${t("status.pending", "Pending")}`}
                                            </span>
                                            <span className="report-id-text">{report.id}</span>
                                        </div>

                                        <div className="driver-card-content">
                                            {report.image && (
                                                <div className="driver-photo-box">
                                                    <img
                                                        src={report.image}
                                                        alt={report.category || "Waste site"}
                                                        loading="lazy"
                                                    />
                                                </div>
                                            )}

                                            <div className="driver-card-details">
                                                <h3 className="card-category-title">
                                                    {t(`categories.${report.category}`, report.category || "Waste Report")}
                                                </h3>

                                                <div className="driver-metrics-row">
                                                    <div className="mini-metric">
                                                        <span>{t("myReports.aiSeverity", "AI Severity")}:</span>
                                                        <strong className={getSeverityClass(report.severity)}>
                                                            {t(`status.${report.severity?.toLowerCase() || "low"}`, report.severity || "Low")}
                                                        </strong>
                                                    </div>

                                                    <div className="mini-metric">
                                                        <span>{t("reportWaste.detectedObjects", "Objects")}:</span>
                                                        <strong>{report.objectCount ?? 0}</strong>
                                                    </div>
                                                </div>

                                                <div className="driver-meta-line">
                                                    <MapPin size={13} />
                                                    <span>
                                                        {typeof report.location?.latitude === "number"
                                                            ? `${report.location.latitude.toFixed(5)}, ${report.location.longitude.toFixed(5)}`
                                                            : "Location N/A"}
                                                    </span>
                                                </div>

                                                <div className="driver-meta-line">
                                                    <Clock size={13} />
                                                    <span>
                                                        {t("admin.reportedAt", "Reported")}: {formatDateTime(report.createdAt)}
                                                    </span>
                                                </div>
                                            </div>
                                        </div>

                                        <div className="driver-card-actions">
                                            <button
                                                className="btn-locate"
                                                onClick={() => {
                                                    setSelectedReport(report);
                                                    const el = document.getElementById("driver-map");
                                                    if (el) el.scrollIntoView({ behavior: "smooth" });
                                                }}
                                            >
                                                <MapPin size={15} /> {t("driver.locateOnMap", "Locate")}
                                            </button>

                                            {!isCollected && !isVerified && (
                                                <button
                                                    className="btn-collect"
                                                    onClick={() => handleCollectReport(report.id)}
                                                >
                                                    <Check size={16} /> {t("driver.markCollected", "Mark Waste Collected")}
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                );
                            })}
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
                    <span>{t("driver.navHome", "Dashboard")}</span>
                </button>

                <button
                    className={`bottom-nav-item ${mobileTab === "hotspots" ? "active" : ""}`}
                    onClick={() => {
                        setMobileTab("hotspots");
                        const el = document.getElementById("driver-hotspots");
                        if (el) el.scrollIntoView({ behavior: "smooth" });
                    }}
                >
                    <Flame size={20} />
                    <span>Hotspots</span>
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
                    <span>{t("driver.navMap", "Route Map")}</span>
                </button>

                <button
                    className={`bottom-nav-item ${mobileTab === "tasks" ? "active" : ""}`}
                    onClick={() => {
                        setMobileTab("tasks");
                        const el = document.getElementById("driver-requests");
                        if (el) el.scrollIntoView({ behavior: "smooth" });
                    }}
                >
                    <ListTodo size={20} />
                    <span>{t("driver.navTasks", "Tasks")}</span>
                </button>
            </nav>
        </div>
    );
}

export default DriverDashboard;