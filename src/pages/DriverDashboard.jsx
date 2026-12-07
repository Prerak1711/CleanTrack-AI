import React, { useMemo, useState, useEffect, useCallback } from "react";
import { useTranslation } from "react-i18next";
import {
    ArrowLeft,
    MapPin,
    CheckCircle,
    Clock,
    Navigation,
    RefreshCw,
    Play,
    Compass,
    LayoutDashboard,
    ListTodo,
    Map as MapIcon,
    Check,
    Menu,
    X,
    Home as HomeIcon,
    ShieldCheck,
    Flame,
    ExternalLink,
} from "lucide-react";

import {
    getAllReports,
    asyncFetchAllReports,
    asyncMarkReportCollected,
    asyncVerifyReport,
} from "../utils/reportStorage";

import {
    asyncUpdateDriverLocation,
    asyncSetDriverOffline,
} from "../utils/driverLocationStorage";

import { calculateDumpingHotspots } from "../utils/patternDetector";
import CollectionMap from "../components/CollectionMap";
import ThemeToggle from "../components/ThemeToggle";
import "./DriverDashboard.css";

import { useAuth } from "../context/AuthContext";
import { supabase } from "../services/supabase";

const DEFAULT_DEPOT_LOCATION = {
    latitude: 23.0225,
    longitude: 72.5714,
};

function DriverDashboard({ onBack = () => {} }) {
    const { t } = useTranslation();
    const { currentUser, logout } = useAuth();

    const driverId =
        currentUser?.uid ||
        currentUser?.id ||
        currentUser?.email ||
        "municipal-driver-1";

    const driverName =
        currentUser?.displayName ||
        currentUser?.name ||
        currentUser?.email?.split("@")[0] ||
        "Municipal Staff";

    const [reports, setReports] = useState(() => {
        try {
            return getAllReports();
        } catch (error) {
            console.error("Failed to load cached reports:", error);
            return [];
        }
    });

    const [selectedReport, setSelectedReport] = useState(null);
    const [selectedHotspotId, setSelectedHotspotId] = useState(null);
    const [showHotspots, setShowHotspots] = useState(true);
    const [isRefreshingReports, setIsRefreshingReports] = useState(false);
    const [mobileTab, setMobileTab] = useState("home");
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
    const [taskFilter, setTaskFilter] = useState("pending");
    const [collectingIds, setCollectingIds] = useState(() => new Set());
    const [verifyingIds, setVerifyingIds] = useState(() => new Set());
    const [actionNotice, setActionNotice] = useState(null);
    const [routeNotice, setRouteNotice] = useState(null);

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

    const showNotice = useCallback((message) => {
        setActionNotice(message);
        setTimeout(() => {
            setActionNotice((prev) => (prev === message ? null : prev));
        }, 4500);
    }, []);

    // Synchronize reports authoritatively from backend/cache
    const syncReports = useCallback(async () => {
        try {
            const latestReports = await asyncFetchAllReports();
            if (Array.isArray(latestReports)) {
                setReports(latestReports);
            }
        } catch (error) {
            console.warn("DRIVER DASHBOARD: Using cached reports:", error?.message || error);
            setReports(getAllReports());
        }
    }, []);

    // Initial load + Realtime + Polling (without self-triggering loop on cleantrack_reports_updated)
    useEffect(() => {
        let isMounted = true;
        let realtimeChannel = null;

        const initialSync = async () => {
            if (isMounted) await syncReports();
        };
        initialSync();

        const handleLocalReportsUpdated = () => {
            if (isMounted) setReports(getAllReports());
        };
        const handleCrossTabStorage = (event) => {
            if (isMounted && (!event.key || event.key === "cleantrack_reports")) {
                setReports(getAllReports());
            }
        };

        window.addEventListener("storage", handleCrossTabStorage);
        window.addEventListener("cleantrack_reports_updated", handleLocalReportsUpdated);

        if (supabase) {
            try {
                realtimeChannel = supabase
                    .channel("driver-reports-realtime")
                    .on(
                        "postgres_changes",
                        { event: "*", schema: "public", table: "reports" },
                        () => {
                            if (isMounted) syncReports();
                        }
                    )
                    .subscribe();
            } catch (err) {
                console.warn("Supabase realtime subscription failed:", err);
            }
        }

        const intervalId = setInterval(() => {
            if (isMounted) syncReports();
        }, 8000);

        return () => {
            isMounted = false;
            window.removeEventListener("storage", handleCrossTabStorage);
            window.removeEventListener("cleantrack_reports_updated", handleLocalReportsUpdated);
            if (realtimeChannel && supabase) supabase.removeChannel(realtimeChannel);
            clearInterval(intervalId);
        };
    }, [syncReports]);

    // Live continuous GPS tracking & periodic backend heartbeat (with depot fallback if GPS blocked)
    useEffect(() => {
        let isMounted = true;
        let watchId = null;
        let lastReportedPos = null;

        const sendHeartbeat = (loc) => {
            if (!loc) return;
            asyncUpdateDriverLocation(loc.driverId, {
                latitude: loc.latitude,
                longitude: loc.longitude,
                accuracy: loc.accuracy ?? null,
                heading: loc.heading ?? null,
                speed: loc.speed ?? null,
                driverName: loc.driverName || driverName,
                isOnline: true,
            }).catch((err) => {
                console.warn("Driver location heartbeat warning:", err);
            });
        };

        const applyFallbackDepotLocation = (reason) => {
            if (!isMounted) return;
            const fallbackLoc = {
                driverId,
                driverName,
                latitude: DEFAULT_DEPOT_LOCATION.latitude,
                longitude: DEFAULT_DEPOT_LOCATION.longitude,
                accuracy: null,
                heading: null,
                speed: null,
                status: "Online",
                isFallback: true,
                updatedAt: new Date().toISOString(),
            };
            setDriverLocation((prev) => prev || fallbackLoc);
            setDriverStatus("Online");
            setIsLocating(false);
            setGpsError(reason);
            if (!lastReportedPos) {
                lastReportedPos = fallbackLoc;
                sendHeartbeat(fallbackLoc);
            }
        };

        if (!("geolocation" in navigator)) {
            applyFallbackDepotLocation("Live GPS unavailable in this browser — using municipal depot coordinates.");
        } else {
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
                    isFallback: false,
                    updatedAt: new Date().toISOString(),
                };

                setDriverLocation(updated);
                setDriverStatus("Online");
                setIsLocating(false);
                setGpsError(null);
                lastReportedPos = updated;
                sendHeartbeat(updated);
            };

            const handlePositionError = (err) => {
                if (!isMounted) return;
                console.warn("Driver geolocation warning:", err?.message || err);
                applyFallbackDepotLocation(
                    "GPS permission unavailable — using municipal depot coordinates for routing."
                );
            };

            watchId = navigator.geolocation.watchPosition(
                handlePositionSuccess,
                handlePositionError,
                { enableHighAccuracy: true, maximumAge: 5000, timeout: 10000 }
            );
        }

        const heartbeatInterval = setInterval(() => {
            if (lastReportedPos) {
                sendHeartbeat(lastReportedPos);
            }
        }, 15000);

        return () => {
            isMounted = false;
            if (watchId !== null && "geolocation" in navigator) {
                navigator.geolocation.clearWatch(watchId);
            }
            clearInterval(heartbeatInterval);
            asyncSetDriverOffline(driverId).catch(() => {});
        };
    }, [driverId, driverName]);

    // Filter reports
    const pendingReports = useMemo(() => {
        return reports.filter(
            (r) =>
                r &&
                r.status !== "collected" &&
                r.status !== "verified" &&
                r.verificationStatus !== "verified"
        );
    }, [reports]);

    const collectedReports = useMemo(() => {
        return reports.filter(
            (r) => r && r.status === "collected" && r.verificationStatus !== "verified"
        );
    }, [reports]);

    const verifiedReports = useMemo(() => {
        return reports.filter(
            (r) => r && (r.verificationStatus === "verified" || r.status === "verified")
        );
    }, [reports]);

    const highCount = useMemo(
        () => pendingReports.filter((r) => r.severity === "High").length,
        [pendingReports]
    );

    const displayedReports = useMemo(() => {
        if (taskFilter === "pending") return pendingReports;
        if (taskFilter === "high") return pendingReports.filter((r) => r.severity === "High");
        if (taskFilter === "collected") return collectedReports;
        if (taskFilter === "verified") return verifiedReports;
        return reports;
    }, [taskFilter, reports, pendingReports, collectedReports, verifiedReports]);

    // Ensure map displays active tab reports + any explicitly focused report
    const mapReports = useMemo(() => {
        const list = [...displayedReports];
        if (selectedReport && !list.some((r) => r.id === selectedReport.id)) {
            list.push(selectedReport);
        }
        return list;
    }, [displayedReports, selectedReport]);

    // Recurring illegal dumping hotspots for municipal awareness
    const hotspotsList = useMemo(() => {
        try {
            const analysis = calculateDumpingHotspots(reports, { minReports: 2 });
            return Array.isArray(analysis?.hotspots) ? analysis.hotspots : [];
        } catch {
            return [];
        }
    }, [reports]);

    // Refresh reports manually
    const refreshReports = async () => {
        setIsRefreshingReports(true);
        try {
            await syncReports();
        } finally {
            setTimeout(() => setIsRefreshingReports(false), 400);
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
        setRouteNotice(null);
        const validPending = pendingReports.filter(
            (r) =>
                typeof r?.location?.latitude === "number" &&
                typeof r?.location?.longitude === "number" &&
                Number.isFinite(r.location.latitude) &&
                Number.isFinite(r.location.longitude)
        );

        if (validPending.length === 0) {
            setRouteNotice(t("driver.noPendingPickups", "No pending waste reports with GPS coordinates to route."));
            return;
        }

        const startPos = driverLocation || DEFAULT_DEPOT_LOCATION;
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

            let totalDist = 0;
            for (let i = 1; i < straightLineCoordinates.length; i++) {
                totalDist += getHaversineDistanceKm(
                    straightLineCoordinates[i - 1][0],
                    straightLineCoordinates[i - 1][1],
                    straightLineCoordinates[i][0],
                    straightLineCoordinates[i][1]
                );
            }

            setRouteData({
                stops: orderedStops,
                distanceKm: Math.max(0.5, totalDist).toFixed(1),
                durationMin: Math.max(3, Math.ceil((totalDist / 25) * 60)),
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
        if (!reportId || collectingIds.has(reportId)) return;

        setCollectingIds((prev) => new Set(prev).add(reportId));

        try {
            await asyncMarkReportCollected(reportId, driverId);
            setReports(getAllReports());

            setRouteData((prev) => {
                if (!prev.stops.some((s) => s.id === reportId)) return prev;
                const remainingStops = prev.stops.filter((s) => s.id !== reportId);
                if (remainingStops.length === 0) {
                    return {
                        stops: [],
                        distanceKm: "0.0",
                        durationMin: 0,
                        isCalculated: false,
                        coordinates: [],
                        error: null,
                    };
                }
                return {
                    ...prev,
                    stops: remainingStops,
                };
            });

            showNotice(t("driver.collectedSuccess", "Collection confirmed! Report moved to Collected queue."));
        } catch (err) {
            console.warn("Report collection sync warning:", err);
            setReports(getAllReports());
        } finally {
            setCollectingIds((prev) => {
                const next = new Set(prev);
                next.delete(reportId);
                return next;
            });
        }
    };

    // Officially verify a collected report (Municipal Staff permission)
    const handleVerifyReport = async (reportId) => {
        if (!reportId || verifyingIds.has(reportId)) return;

        setVerifyingIds((prev) => new Set(prev).add(reportId));

        try {
            await asyncVerifyReport(reportId, "verified", currentUser?.role || "municipal");
            setReports(getAllReports());
            showNotice(t("admin.reportVerifiedSuccess", "Report officially verified and +10 CleanPoints awarded!"));
        } catch (err) {
            console.warn("Municipal verification sync warning:", err);
            setReports(getAllReports());
        } finally {
            setVerifyingIds((prev) => {
                const next = new Set(prev);
                next.delete(reportId);
                return next;
            });
        }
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
                return "severity-high";
            case "Medium":
                return "severity-medium";
            default:
                return "severity-low";
        }
    };

    const handleLogout = async () => {
        try {
            await asyncSetDriverOffline(driverId);
        } catch {
            // Ignore offline error during logout
        }
        await logout();
    };

    const scrollToSection = (sectionId, tabName) => {
        if (tabName) setMobileTab(tabName);
        if (sectionId === "top") {
            window.scrollTo({ top: 0, behavior: "smooth" });
            return;
        }
        const el = document.getElementById(sectionId);
        if (el) el.scrollIntoView({ behavior: "smooth" });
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
                        <div className="brand-badge">{t("driver.tag", "MUNICIPAL FLEET OPERATIONS")}</div>
                        <h1>{t("driver.portalTitle", "Municipal Operations")}</h1>
                    </div>
                </div>

                <div className="driver-header-right">
                    <div className="desktop-header-controls">
                        <ThemeToggle variant="compact" />

                        <div className={`driver-live-status ${(driverStatus || "Offline").toLowerCase()}`}>
                            <span className="status-dot"></span>
                            <span>
                                {isLocating
                                    ? "Locating GPS..."
                                    : driverLocation?.isFallback
                                    ? "Depot Mode"
                                    : driverStatus === "Online"
                                    ? "GPS Live"
                                    : "Offline"}
                            </span>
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
                                onClick={handleLogout}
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
                                    {t("driver.portalTitle", "Municipal Operations")}
                                </h2>
                            </div>
                            <button className="drawer-close" onClick={() => setMobileMenuOpen(false)}>
                                <X size={20} />
                            </button>
                        </div>

                        <div className="drawer-body">
                            <div className={`driver-live-status ${(driverStatus || "Offline").toLowerCase()}`} style={{ width: "fit-content" }}>
                                <span className="status-dot"></span>
                                <span>
                                    {isLocating
                                        ? "Locating GPS..."
                                        : driverLocation?.isFallback
                                        ? "Municipal Depot Mode Active"
                                        : driverStatus === "Online"
                                        ? "GPS Live Tracking Active"
                                        : "GPS Tracking Offline"}
                                </span>
                            </div>

                            <div className="drawer-nav-section">
                                <button
                                    className="drawer-link-item"
                                    onClick={() => {
                                        setMobileMenuOpen(false);
                                        scrollToSection("top", "home");
                                    }}
                                >
                                    <HomeIcon size={18} />
                                    <span>Dashboard Overview</span>
                                </button>

                                <button
                                    className="drawer-link-item"
                                    onClick={() => {
                                        setMobileMenuOpen(false);
                                        scrollToSection("driver-requests", "tasks");
                                    }}
                                >
                                    <ListTodo size={18} />
                                    <span>Today's Tasks ({pendingReports.length})</span>
                                </button>

                                <button
                                    className="drawer-link-item"
                                    onClick={() => {
                                        setMobileMenuOpen(false);
                                        scrollToSection("driver-map", "map");
                                    }}
                                >
                                    <MapIcon size={18} />
                                    <span>Interactive Route Map</span>
                                </button>

                                <button
                                    className="drawer-link-item"
                                    onClick={() => {
                                        setMobileMenuOpen(false);
                                        scrollToSection("driver-route", "route");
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
                                        <span>{currentUser.email || "municipal@cleantrack.demo"}</span>
                                    </div>
                                    <button
                                        className="drawer-logout-action"
                                        onClick={() => {
                                            setMobileMenuOpen(false);
                                            handleLogout();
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
                {actionNotice && (
                    <div className="route-stats-pill" style={{ width: "100%" }}>
                        ✓ {actionNotice}
                    </div>
                )}

                {/* 0. QUICK KPI OVERVIEW */}
                <section className="driver-kpi-section" aria-label="Operations Summary">
                    <button
                        type="button"
                        className={`kpi-card ${taskFilter === "pending" ? "active" : ""}`}
                        onClick={() => setTaskFilter("pending")}
                    >
                        <span className="kpi-title">{t("driver.pendingCollections", "Pending Pickups")}</span>
                        <span className="kpi-count orange">{pendingReports.length}</span>
                    </button>

                    <button
                        type="button"
                        className={`kpi-card ${taskFilter === "high" ? "active" : ""}`}
                        onClick={() => setTaskFilter("high")}
                    >
                        <span className="kpi-title">{t("driver.highPriority", "High Priority")}</span>
                        <span className="kpi-count purple">{highCount}</span>
                    </button>

                    <button
                        type="button"
                        className={`kpi-card ${taskFilter === "collected" ? "active" : ""}`}
                        onClick={() => setTaskFilter("collected")}
                    >
                        <span className="kpi-title">{t("driver.filterCollected", "Collected")}</span>
                        <span className="kpi-count blue">{collectedReports.length}</span>
                    </button>

                    <button
                        type="button"
                        className={`kpi-card ${taskFilter === "verified" ? "active" : ""}`}
                        onClick={() => setTaskFilter("verified")}
                    >
                        <span className="kpi-title">{t("driver.filterVerified", "Verified")}</span>
                        <span className="kpi-count green">{verifiedReports.length}</span>
                    </button>
                </section>

                {/* 1. MAP SECTION: LIVE WASTE LOCATIONS & NAVIGATION */}
                <section className="driver-map-section" id="driver-map">
                    <div className="map-control-bar">
                        <div className="live-location-badge">
                            <span className="pulsing-green-dot"></span>
                            {t("driver.liveLocation", "Live Waste Locations & GPS")}
                        </div>
                        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                            {hotspotsList.length > 0 && (
                                <button
                                    type="button"
                                    className="view-map-btn"
                                    onClick={() => setShowHotspots((prev) => !prev)}
                                >
                                    <Flame size={14} />
                                    {showHotspots ? "Hide Hotspots" : `Show Hotspots (${hotspotsList.length})`}
                                </button>
                            )}
                            <button
                                type="button"
                                className="view-map-btn"
                                onClick={() => {
                                    setSelectedReport(null);
                                    setSelectedHotspotId(null);
                                    scrollToSection("driver-map", "map");
                                }}
                            >
                                <MapIcon size={14} />
                                {t("driver.viewFullMap", "View Full Map")}
                            </button>
                        </div>
                    </div>

                    {gpsError && (
                        <div className="gps-error-alert">
                            <Compass size={15} />
                            <span>{gpsError}</span>
                        </div>
                    )}

                    <CollectionMap
                        reports={mapReports}
                        driverLocation={driverLocation}
                        hotspots={hotspotsList}
                        showHotspotsLayer={showHotspots}
                        selectedReportId={selectedReport?.id}
                        selectedHotspotId={selectedHotspotId}
                        onSelectReport={(report) => {
                            setSelectedHotspotId(null);
                            setSelectedReport(report);
                        }}
                        onSelectHotspot={(hotspot) => {
                            setSelectedReport(null);
                            setSelectedHotspotId(hotspot?.id || null);
                        }}
                        onClearSelection={() => {
                            setSelectedReport(null);
                            setSelectedHotspotId(null);
                        }}
                        routeCoordinates={routeData.coordinates}
                        routeStops={routeData.stops}
                        height="clamp(280px, 38vh, 460px)"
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

                    {routeNotice && (
                        <div className="gps-error-alert">
                            <Compass size={15} />
                            <span>{routeNotice}</span>
                        </div>
                    )}

                    {routeData.isCalculated && routeData.stops.length > 0 && (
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
                                    <button
                                        type="button"
                                        key={stop.id || index}
                                        className={`stop-chip ${
                                            selectedReport?.id === stop.id ? "active" : ""
                                        }`}
                                        onClick={() => {
                                            setSelectedReport(stop);
                                            scrollToSection("driver-map", "map");
                                        }}
                                    >
                                        <span className="chip-index">#{index + 1}</span>
                                        <span className="chip-id">{stop.category || "Waste"}</span>
                                        <span className="chip-category">
                                            {typeof stop.location?.latitude === "number"
                                                ? `${stop.location.latitude.toFixed(3)}, ${stop.location.longitude.toFixed(3)}`
                                                : "GPS"}
                                        </span>
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}
                </section>

                {/* 3. TODAY'S COLLECTION TASKS */}
                <section className="driver-requests-section" id="driver-requests">
                    <div className="section-title-row">
                        <div>
                            <h2>{t("driver.todays", "Today's Collection Tasks")}</h2>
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
                                className={`task-filter-pill ${taskFilter === "high" ? "active" : ""}`}
                                onClick={() => setTaskFilter("high")}
                            >
                                <span>{t("driver.highPriority", "High")}</span>
                                <span className="pill-badge">{highCount}</span>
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
                            <p>{t("driver.noPendingPickups", "No waste collection reports in this queue.")}</p>
                            <button
                                type="button"
                                className="empty-refresh-btn"
                                onClick={refreshReports}
                                disabled={isRefreshingReports}
                            >
                                <RefreshCw size={14} className={isRefreshingReports ? "spin-icon" : ""} />
                                {t("driver.checkForNew", "Check for New Reports")}
                            </button>
                        </div>
                    ) : (
                        <div className="driver-reports-list">
                            {displayedReports.map((report) => {
                                const isVerified =
                                    report.verificationStatus === "verified" ||
                                    report.status === "verified";
                                const isCollected = report.status === "collected" && !isVerified;
                                const isCollecting = collectingIds.has(report.id);
                                const isVerifying = verifyingIds.has(report.id);
                                const hasCoords =
                                    typeof report.location?.latitude === "number" &&
                                    typeof report.location?.longitude === "number";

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
                                            <span className={`status-badge-chip ${isVerified ? "verified" : report.status || "pending"}`}>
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
                                                            {t(
                                                                `status.${String(report.severity || "low").toLowerCase()}`,
                                                                report.severity || "Low"
                                                            )}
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
                                                        {hasCoords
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
                                                type="button"
                                                className="btn-locate"
                                                onClick={() => {
                                                    setSelectedHotspotId(null);
                                                    setSelectedReport(report);
                                                    scrollToSection("driver-map", "map");
                                                }}
                                            >
                                                <MapPin size={15} /> {t("driver.locateOnMap", "Locate")}
                                            </button>

                                            {hasCoords && (
                                                <a
                                                    className="btn-open-maps"
                                                    href={`https://www.google.com/maps/dir/?api=1&destination=${report.location.latitude},${report.location.longitude}`}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                >
                                                    <ExternalLink size={14} /> {t("driver.openInMaps", "Directions")}
                                                </a>
                                            )}

                                            {!isCollected && !isVerified && (
                                                <button
                                                    type="button"
                                                    className="btn-collect"
                                                    disabled={isCollecting}
                                                    onClick={() => handleCollectReport(report.id)}
                                                >
                                                    <Check size={16} />{" "}
                                                    {isCollecting
                                                        ? "Updating..."
                                                        : t("driver.markCollected", "Mark as Collected")}
                                                </button>
                                            )}

                                            {isCollected && !isVerified && (
                                                <button
                                                    type="button"
                                                    className="btn-collect"
                                                    disabled={isVerifying}
                                                    onClick={() => handleVerifyReport(report.id)}
                                                >
                                                    <ShieldCheck size={16} />{" "}
                                                    {isVerifying
                                                        ? "Verifying..."
                                                        : t("admin.verifyReport", "Verify (+10 pts)")}
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </section>

                {/* 4. RECURRING HOTSPOTS AWARENESS (MUNICIPAL OPERATIONS) */}
                {hotspotsList.length > 0 && (
                    <section className="municipal-hotspots-section" id="driver-hotspots">
                        <div className="section-title-row">
                            <div>
                                <div className="hotspot-badge-tag-orange">
                                    <Flame size={13} />
                                    Recurring Dumping Zones ({hotspotsList.length})
                                </div>
                                <h2>Priority Municipal Hotspots</h2>
                            </div>
                        </div>

                        <div className="municipal-hotspots-stack">
                            {hotspotsList.slice(0, 5).map((hotspot) => {
                                const isHigh = hotspot.risk_level === "HIGH";
                                return (
                                    <div
                                        key={hotspot.id}
                                        className={`municipal-hotspot-card ${isHigh ? "high-priority" : "medium-priority"}`}
                                    >
                                        <div className="m-hotspot-header">
                                            <span className={`m-risk-badge ${isHigh ? "high" : "medium"}`}>
                                                {hotspot.risk_level} Risk
                                            </span>
                                            <span className="m-score-tag">
                                                Score: {hotspot.risk_score}/100
                                            </span>
                                        </div>

                                        <div className="m-hotspot-body-grid">
                                            <div>
                                                <span className="m-sub-label">Category:</span>
                                                <strong className="m-sub-val">{hotspot.dominant_category || "Mixed Waste"}</strong>
                                            </div>
                                            <div>
                                                <span className="m-sub-label">Reports:</span>
                                                <strong className="m-sub-val">{hotspot.report_count}</strong>
                                            </div>
                                        </div>

                                        <div className="m-hotspot-actions">
                                            <button
                                                type="button"
                                                className="btn-m-view-map"
                                                onClick={() => {
                                                    setShowHotspots(true);
                                                    setSelectedReport(null);
                                                    setSelectedHotspotId(hotspot.id);
                                                    scrollToSection("driver-map", "map");
                                                }}
                                            >
                                                <MapPin size={14} /> View on Map
                                            </button>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </section>
                )}
            </main>

            {/* FIXED BOTTOM NAVIGATION */}
            <nav className="driver-bottom-nav">
                <button
                    className={`bottom-nav-item ${mobileTab === "home" ? "active" : ""}`}
                    onClick={() => scrollToSection("top", "home")}
                >
                    <LayoutDashboard size={20} />
                    <span>{t("driver.navHome", "Dashboard")}</span>
                </button>

                <button
                    className={`bottom-nav-item ${mobileTab === "map" ? "active" : ""}`}
                    onClick={() => scrollToSection("driver-map", "map")}
                >
                    <MapIcon size={20} />
                    <span>{t("driver.navMap", "Map")}</span>
                </button>

                <button
                    className={`bottom-nav-item ${mobileTab === "route" ? "active" : ""}`}
                    onClick={() => scrollToSection("driver-route", "route")}
                >
                    <Navigation size={20} />
                    <span>{t("driver.navRoute", "Route")}</span>
                </button>

                <button
                    className={`bottom-nav-item ${mobileTab === "tasks" ? "active" : ""}`}
                    onClick={() => scrollToSection("driver-requests", "tasks")}
                >
                    <ListTodo size={20} />
                    <span>{t("driver.navTasks", "Tasks")}</span>
                </button>
            </nav>
        </div>
    );
}

export default DriverDashboard;