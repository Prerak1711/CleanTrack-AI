import React, { useState, useEffect, useMemo } from "react";
import { useTranslation } from "react-i18next";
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
    Menu,
    X,
    Home as HomeIcon,
    BarChart3,
    ShieldCheck,
    Flame,
    Sparkles,
    AlertOctagon,
    Activity,
    Layers,
    Info,
    Search,
} from "lucide-react";

import { getAllReports, asyncFetchAllReports, verifyReport, asyncVerifyReport, asyncVerifyAllReports } from "../utils/reportStorage";
import { getDriverLocations, getDriverStatus, asyncFetchActiveDrivers } from "../utils/driverLocationStorage";
import { calculateDumpingHotspots, generateDemoHotspotReports, DEFAULT_RADIUS_METERS } from "../utils/patternDetector";
import CollectionMap from "../components/CollectionMap";
import ThemeToggle from "../components/ThemeToggle";
import { formatLocalizedDateTime } from "../i18n";
import "./AdminDashboard.css";

import { useAuth } from "../context/AuthContext";
import { supabase } from "../services/supabase";

function AdminDashboard({ onBack }) {
    const { t, i18n } = useTranslation();
    const { currentUser, logout } = useAuth();
    const [reports, setReports] = useState(() => getAllReports());
    const [driverLocations, setDriverLocations] = useState(() => getDriverLocations());
    const [selectedDriverId, setSelectedDriverId] = useState(null);
    const [selectedReport, setSelectedReport] = useState(null);
    const [mobileTab, setMobileTab] = useState("overview");
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
    const [isRefreshing, setIsRefreshing] = useState(false);
    const [adminFilter, setAdminFilter] = useState("all");

    // Hotspot pattern detector states
    const [isDemoMode, setIsDemoMode] = useState(false);
    const [hotspotFilter, setHotspotFilter] = useState("all");
    const [selectedHotspot, setSelectedHotspot] = useState(null);
    const [selectedHotspotId, setSelectedHotspotId] = useState(null);
    const [hotspotRadiusMeters, setHotspotRadiusMeters] = useState(DEFAULT_RADIUS_METERS);
    const [showHotspotsLayer, setShowHotspotsLayer] = useState(true);
    const [inspectionTaskNotice, setInspectionTaskNotice] = useState(null);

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

        const handleLocalReportsUpdated = () => {
            if (isMounted) setReports(getAllReports());
        };
        const handleStorageChange = () => {
            if (isMounted) setReports(getAllReports());
        };
        window.addEventListener("storage", handleStorageChange);
        window.addEventListener("cleantrack_reports_updated", handleLocalReportsUpdated);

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

        const intervalId = setInterval(syncAll, 8000);

        return () => {
            isMounted = false;
            window.removeEventListener("storage", handleStorageChange);
            window.removeEventListener("cleantrack_reports_updated", handleLocalReportsUpdated);
            if (realtimeChannel && supabase) supabase.removeChannel(realtimeChannel);
            clearInterval(intervalId);
        };
    }, []);

    // State for tracking active verification progress
    const [verifyingIds, setVerifyingIds] = useState(new Set());
    const [isVerifyingAll, setIsVerifyingAll] = useState(false);

    // Effective reports (includes realistic demo dataset when demo mode is active)
    const effectiveReports = useMemo(() => {
        if (isDemoMode) {
            return [...generateDemoHotspotReports(), ...reports];
        }
        return reports;
    }, [isDemoMode, reports]);

    // Illegal Dumping Hotspots Pattern Detection
    const hotspotsAnalysis = useMemo(() => {
        return calculateDumpingHotspots(effectiveReports, {
            radiusMeters: hotspotRadiusMeters,
            minReports: 2,
        });
    }, [effectiveReports, hotspotRadiusMeters]);

    const hotspotsList = hotspotsAnalysis.hotspots || [];
    const hotspotsSummary = hotspotsAnalysis.summary || {};

    const filteredHotspots = useMemo(() => {
        if (hotspotFilter === "high") return hotspotsList.filter((h) => h.risk_level === "HIGH");
        if (hotspotFilter === "medium") return hotspotsList.filter((h) => h.risk_level === "MEDIUM");
        if (hotspotFilter === "low") return hotspotsList.filter((h) => h.risk_level === "LOW");
        if (hotspotFilter === "medical") return hotspotsList.filter((h) => h.has_medical_waste);
        return hotspotsList;
    }, [hotspotsList, hotspotFilter]);

    // Filter Reports (Actionable vs Historical)
    const unverifiedReports = useMemo(() => {
        return reports.filter((r) => r.verificationStatus !== "verified" && r.status !== "verified");
    }, [reports]);

    const pendingReports = useMemo(() => {
        return reports.filter((r) => r.status !== "collected" && r.status !== "verified" && r.verificationStatus !== "verified");
    }, [reports]);

    const collectedReports = useMemo(() => {
        return reports.filter((r) => r.status === "collected" && r.status !== "verified" && r.verificationStatus !== "verified");
    }, [reports]);

    const verifiedReports = useMemo(() => {
        return reports.filter((r) => r.verificationStatus === "verified" || r.status === "verified");
    }, [reports]);

    const highCount = useMemo(() => {
        return unverifiedReports.filter((r) => r.severity === "High").length;
    }, [unverifiedReports]);

    const displayedReports = useMemo(() => {
        if (adminFilter === "pending") return pendingReports;
        if (adminFilter === "high") return unverifiedReports.filter((r) => r.severity === "High");
        if (adminFilter === "collected") return collectedReports;
        if (adminFilter === "verified") return verifiedReports;
        // Default "all" strictly returns only reports awaiting verification (once verified, they leave this queue)
        return unverifiedReports;
    }, [adminFilter, unverifiedReports, pendingReports, collectedReports, verifiedReports]);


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
            const status = getDriverStatus(driver);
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

    // Verify single report
    const handleVerifyReport = async (reportId) => {
        setVerifyingIds((prev) => new Set(prev).add(reportId));
        verifyReport(reportId, "verified", currentUser?.role || "admin");
        setReports(getAllReports());

        try {
            await asyncVerifyReport(reportId, "verified", currentUser?.role || "admin");
            setReports(getAllReports());
        } catch (err) {
            console.warn("Verification sync warning:", err);
        } finally {
            setVerifyingIds((prev) => {
                const next = new Set(prev);
                next.delete(reportId);
                return next;
            });
        }
    };

    // Bulk verify all unverified reports
    const handleVerifyAllReports = async () => {
        const unverified = reports.filter((r) => r.verificationStatus !== "verified" && r.status !== "verified");
        if (unverified.length === 0) return;

        setIsVerifyingAll(true);
        unverified.forEach((r) => verifyReport(r.id, "verified", currentUser?.role || "admin"));
        setReports(getAllReports());

        try {
            await asyncVerifyAllReports(unverified.map((r) => r.id), currentUser?.role || "admin");
            setReports(getAllReports());
        } catch (err) {
            console.warn("Bulk verification sync warning:", err);
        } finally {
            setIsVerifyingAll(false);
        }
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
            setInspectionTaskNotice("Driver location is currently unavailable for route inspection.");
            setTimeout(() => setInspectionTaskNotice(null), 4000);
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
        return formatLocalizedDateTime(dateStr, i18n.language) || String(dateStr);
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

    const handleCreateInspectionTask = (hotspot) => {
        setInspectionTaskNotice(`✅ Inspection Task Dispatched for Hotspot ${hotspot.id} (${hotspot.dominant_category}). Priority assigned to Municipal Fleet.`);
        setTimeout(() => setInspectionTaskNotice(null), 6000);
    };

    return (
        <div className="admin-page">
            {/* HEADER */}
            <header className="admin-header">
                <div className="admin-header-left">
                    <button className="back-button" onClick={onBack} title={t("common.back", "Back")}>
                        <ArrowLeft size={18} />
                    </button>
                    <div className="admin-brand">
                        <div className="brand-badge">{t("common.appName", "CleanTrack")} AI</div>
                        <h1>{t("admin.title", "Admin Dashboard")}</h1>
                    </div>
                </div>

                <div className="admin-header-right">
                    <div className="desktop-header-controls">
                        <ThemeToggle variant="compact" />

                        <div className="live-sync-pill">
                            <Radio size={13} className="pulse-icon" />
                            Live Sync
                        </div>

                        <button
                            className="refresh-icon-btn"
                            onClick={handleManualRefresh}
                            disabled={isRefreshing}
                            title="Refresh Data"
                        >
                            <RefreshCw size={16} className={isRefreshing ? "spin-icon" : ""} />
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
                            <div className="admin-brand">
                                <div className="brand-badge">{t("common.appName", "CleanTrack")} AI</div>
                                <h2 style={{ fontSize: "16px", fontWeight: 800, color: "var(--ct-text-main)", margin: 0 }}>
                                    {t("admin.title", "Admin Dashboard")}
                                </h2>
                            </div>
                            <button className="drawer-close" onClick={() => setMobileMenuOpen(false)}>
                                <X size={20} />
                            </button>
                        </div>

                        <div className="drawer-body">
                            <div className="live-sync-pill" style={{ width: "fit-content" }}>
                                <Radio size={13} className="pulse-icon" />
                                <span>Live Municipal Sync Active</span>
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
                                        const el = document.getElementById("admin-overview");
                                        if (el) el.scrollIntoView({ behavior: "smooth" });
                                    }}
                                >
                                    <BarChart3 size={18} />
                                    <span>Overview & KPIs</span>
                                </button>

                                <button
                                    className="drawer-link-item"
                                    onClick={() => {
                                        setMobileMenuOpen(false);
                                        const el = document.getElementById("admin-hotspots");
                                        if (el) el.scrollIntoView({ behavior: "smooth" });
                                    }}
                                >
                                    <Flame size={18} />
                                    <span>Illegal Dumping Hotspots ({hotspotsList.length})</span>
                                </button>

                                <button
                                    className="drawer-link-item"
                                    onClick={() => {
                                        setMobileMenuOpen(false);
                                        const el = document.getElementById("admin-map");
                                        if (el) el.scrollIntoView({ behavior: "smooth" });
                                    }}
                                >
                                    <MapIcon size={18} />
                                    <span>Operational Fleet Map</span>
                                </button>

                                <button
                                    className="drawer-link-item"
                                    onClick={() => {
                                        setMobileMenuOpen(false);
                                        const el = document.getElementById("admin-verify");
                                        if (el) el.scrollIntoView({ behavior: "smooth" });
                                    }}
                                >
                                    <ShieldCheck size={18} />
                                    <span>Verification Reports ({pendingReports.length})</span>
                                </button>

                                <button
                                    className="drawer-link-item"
                                    onClick={() => {
                                        setMobileMenuOpen(false);
                                        const el = document.getElementById("admin-drivers");
                                        if (el) el.scrollIntoView({ behavior: "smooth" });
                                    }}
                                >
                                    <Truck size={18} />
                                    <span>Active Driver Fleet ({onlineDriversCount})</span>
                                </button>

                                <button
                                    className="drawer-link-item"
                                    onClick={() => {
                                        handleManualRefresh();
                                    }}
                                >
                                    <RefreshCw size={18} className={isRefreshing ? "spin-icon" : ""} />
                                    <span>{isRefreshing ? "Refreshing..." : "Refresh Live Data"}</span>
                                </button>
                            </div>

                            <div className="drawer-divider-line" />

                            <div className="drawer-controls-section">
                                <ThemeToggle variant="drawer" />
                            </div>

                            {currentUser && (
                                <div className="drawer-footer-user">
                                    <div className="drawer-user-info">
                                        <strong>🏛️ {currentUser.displayName || currentUser.name || "Municipal Admin"}</strong>
                                        <span>{currentUser.email || "admin@cleantrack.gov"}</span>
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

            {/* TASK DISPATCH TOAST NOTIFICATION */}
            {inspectionTaskNotice && (
                <div className="hotspot-dispatch-toast">
                    <CheckCircle size={18} />
                    <span>{inspectionTaskNotice}</span>
                    <button onClick={() => setInspectionTaskNotice(null)} className="toast-close-btn">
                        <X size={14} />
                    </button>
                </div>
            )}

            {/* MAIN CONTENT */}
            <main className="admin-main-container">
                {/* 1. SUMMARY BANNER */}
                <section className="admin-summary-banner" id="admin-overview">
                    <div className="summary-text-block">
                        <h2>{t("admin.title", "Admin Dashboard")}</h2>
                        <p>{t("admin.subtitle", "Municipal verification, fleet tracking & city-wide waste analytics.")}</p>
                    </div>
                    <button
                        className={`total-reports-badge ${adminFilter === "all" ? "active" : ""}`}
                        onClick={() => {
                            setAdminFilter("all");
                            const el = document.getElementById("admin-verify");
                            if (el) el.scrollIntoView({ behavior: "smooth" });
                        }}
                    >
                        {t("admin.totalReports", `${reports.length} Total Reports`, { count: reports.length })}
                    </button>
                </section>

                {/* 2. 4-METRICS KPI GRID (INTERACTIVE FILTERS) */}
                <section className="admin-kpi-grid">
                    <button
                        type="button"
                        className="admin-kpi-card green"
                        onClick={() => {
                            const el = document.getElementById("admin-drivers");
                            if (el) el.scrollIntoView({ behavior: "smooth" });
                        }}
                    >
                        <div className="kpi-icon-wrap">
                            <Truck size={20} />
                        </div>
                        <div className="kpi-details">
                            <span className="kpi-tag">{t("admin.activeDrivers", "Active Drivers")}</span>
                            <strong className="kpi-num">{onlineDriversCount}</strong>
                            <span className="kpi-sub">{staleDriversCount} {t("admin.stale", "stale")} • {offlineDriversCount} {t("driver.offline", "offline")}</span>
                        </div>
                    </button>

                    <button
                        type="button"
                        className={`admin-kpi-card red ${adminFilter === "high" ? "active" : ""}`}
                        onClick={() => {
                            setAdminFilter("high");
                            const el = document.getElementById("admin-verify");
                            if (el) el.scrollIntoView({ behavior: "smooth" });
                        }}
                    >
                        <div className="kpi-icon-wrap">
                            <AlertTriangle size={20} />
                        </div>
                        <div className="kpi-details">
                            <span className="kpi-tag">{t("admin.highPriority", "High Priority")}</span>
                            <strong className="kpi-num">{highCount}</strong>
                            <span className="kpi-sub">{t("admin.immediateAction", "Immediate Action Needed")}</span>
                        </div>
                    </button>

                    <button
                        type="button"
                        className={`admin-kpi-card amber ${adminFilter === "collected" ? "active" : ""}`}
                        onClick={() => {
                            setAdminFilter("collected");
                            const el = document.getElementById("admin-verify");
                            if (el) el.scrollIntoView({ behavior: "smooth" });
                        }}
                    >
                        <div className="kpi-icon-wrap">
                            <Clock size={20} />
                        </div>
                        <div className="kpi-details">
                            <span className="kpi-tag">{t("admin.collectedAwaiting", "Awaiting Verification")}</span>
                            <strong className="kpi-num">{collectedReports.length}</strong>
                            <span className="kpi-sub">{t("admin.readyVerification", "Ready for Verification")}</span>
                        </div>
                    </button>

                    <button
                        type="button"
                        className={`admin-kpi-card blue ${adminFilter === "verified" ? "active" : ""}`}
                        onClick={() => {
                            setAdminFilter("verified");
                            const el = document.getElementById("admin-verify");
                            if (el) el.scrollIntoView({ behavior: "smooth" });
                        }}
                    >
                        <div className="kpi-icon-wrap">
                            <CheckCircle size={20} />
                        </div>
                        <div className="kpi-details">
                            <span className="kpi-tag">{t("admin.municipallyVerified", "Municipally Verified")}</span>
                            <strong className="kpi-num">{verifiedReports.length}</strong>
                            <span className="kpi-sub">{t("admin.pointsDistributed", "CleanPoints Distributed")}</span>
                        </div>
                    </button>
                </section>

                {/* =========================================================================
                    FEATURE: ILLEGAL DUMPING PATTERN DETECTOR (HOTSPOTS SECTION)
                ========================================================================= */}
                <section className="admin-hotspots-section" id="admin-hotspots">
                    <div className="hotspots-section-header">
                        <div className="hotspots-header-title">
                            <div className="hotspots-badge-tag">
                                <Flame size={14} />
                                <span>AI Pattern Recognition</span>
                            </div>
                            <h2>Illegal Dumping Hotspots</h2>
                            <p>
                                Geospatial clustering ({hotspotRadiusMeters}m radius) & temporal recurrence analysis of citizen waste reports to identify high-risk illegal dumping areas.
                            </p>
                        </div>

                        {/* Demo Mode Toggle Switch */}
                        <div className="hotspots-demo-toggle-wrap">
                            <label className="demo-toggle-label" title="Toggle sample recurring dumping scenarios (e.g. Civil Hospital Medical Waste)">
                                <span className="demo-toggle-text">
                                    🧪 Demo Hotspots
                                    {isDemoMode && <span className="demo-active-badge">ACTIVE</span>}
                                </span>
                                <input
                                    type="checkbox"
                                    checked={isDemoMode}
                                    onChange={(e) => setIsDemoMode(e.target.checked)}
                                    className="demo-toggle-input"
                                />
                                <span className="demo-toggle-slider"></span>
                            </label>
                        </div>
                    </div>

                    {/* Notice for Demo Mode */}
                    {isDemoMode && (
                        <div className="demo-mode-alert-banner">
                            <Info size={16} />
                            <span>
                                <strong>DEMO / TEST MODE ACTIVE:</strong> Showing simulated recurring hotspots (including high-risk medical waste near Civil Hospital). Demo data is isolated and does not alter production reports.
                            </span>
                        </div>
                    )}

                    {/* Hotspots Summary KPI Cards */}
                    <div className="hotspots-kpi-row">
                        <div
                            className={`hotspot-kpi-card total ${hotspotFilter === "all" ? "active" : ""}`}
                            onClick={() => setHotspotFilter("all")}
                        >
                            <span className="kpi-label">Total Hotspots</span>
                            <strong className="kpi-value">{hotspotsSummary.total_hotspots || 0}</strong>
                            <span className="kpi-meta">Clustered Areas</span>
                        </div>

                        <div
                            className={`hotspot-kpi-card high ${hotspotFilter === "high" ? "active" : ""}`}
                            onClick={() => setHotspotFilter("high")}
                        >
                            <span className="kpi-label">🔴 High Risk</span>
                            <strong className="kpi-value">{hotspotsSummary.high_risk_count || 0}</strong>
                            <span className="kpi-meta">Risk Score 70–100</span>
                        </div>

                        <div
                            className={`hotspot-kpi-card medium ${hotspotFilter === "medium" ? "active" : ""}`}
                            onClick={() => setHotspotFilter("medium")}
                        >
                            <span className="kpi-label">🟠 Medium Risk</span>
                            <strong className="kpi-value">{hotspotsSummary.medium_risk_count || 0}</strong>
                            <span className="kpi-meta">Risk Score 40–69</span>
                        </div>

                        <div
                            className={`hotspot-kpi-card low ${hotspotFilter === "low" ? "active" : ""}`}
                            onClick={() => setHotspotFilter("low")}
                        >
                            <span className="kpi-label">🟡 Low Risk</span>
                            <strong className="kpi-value">{hotspotsSummary.low_risk_count || 0}</strong>
                            <span className="kpi-meta">Risk Score 0–39</span>
                        </div>

                        <div
                            className={`hotspot-kpi-card medical ${hotspotFilter === "medical" ? "active" : ""}`}
                            onClick={() => setHotspotFilter("medical")}
                        >
                            <span className="kpi-label">☣️ Medical Hotspots</span>
                            <strong className="kpi-value">{hotspotsSummary.medical_hotspots_count || 0}</strong>
                            <span className="kpi-meta">Sharps / Biohazard</span>
                        </div>
                    </div>

                    {/* Hotspot Filter Pills */}
                    <div className="hotspot-filter-bar">
                        <div className="filter-pill-group">
                            <button
                                className={`hotspot-filter-pill ${hotspotFilter === "all" ? "active" : ""}`}
                                onClick={() => setHotspotFilter("all")}
                            >
                                All Hotspots ({hotspotsList.length})
                            </button>
                            <button
                                className={`hotspot-filter-pill high ${hotspotFilter === "high" ? "active" : ""}`}
                                onClick={() => setHotspotFilter("high")}
                            >
                                High Risk ({hotspotsSummary.high_risk_count || 0})
                            </button>
                            <button
                                className={`hotspot-filter-pill medium ${hotspotFilter === "medium" ? "active" : ""}`}
                                onClick={() => setHotspotFilter("medium")}
                            >
                                Medium Risk ({hotspotsSummary.medium_risk_count || 0})
                            </button>
                            <button
                                className={`hotspot-filter-pill low ${hotspotFilter === "low" ? "active" : ""}`}
                                onClick={() => setHotspotFilter("low")}
                            >
                                Low Risk ({hotspotsSummary.low_risk_count || 0})
                            </button>
                            <button
                                className={`hotspot-filter-pill medical ${hotspotFilter === "medical" ? "active" : ""}`}
                                onClick={() => setHotspotFilter("medical")}
                            >
                                ☣️ Medical Waste ({hotspotsSummary.medical_hotspots_count || 0})
                            </button>
                        </div>

                        <div className="hotspot-radius-indicator">
                            <span className="radius-tag">Radius: {hotspotRadiusMeters}m</span>
                        </div>
                    </div>

                    {/* Hotspots List / Table */}
                    {filteredHotspots.length === 0 ? (
                        <div className="empty-hotspots-panel">
                            <Shield size={36} color="#94a3b8" />
                            <h4>No Recurring Dumping Hotspots in this Category</h4>
                            <p>
                                When multiple citizen reports occur in the same vicinity ({hotspotRadiusMeters}m radius), the AI pattern detector will automatically highlight them here.
                            </p>
                            {!isDemoMode && (
                                <button className="btn-enable-demo-mode" onClick={() => setIsDemoMode(true)}>
                                    🧪 Enable Demo Mode to see Simulated Hotspots
                                </button>
                            )}
                        </div>
                    ) : (
                        <div className="hotspots-grid-stack">
                            {filteredHotspots.map((hotspot) => {
                                const isHigh = hotspot.risk_level === "HIGH";
                                const isMed = hotspot.risk_level === "MEDIUM";

                                return (
                                    <div
                                        key={hotspot.id}
                                        className={`hotspot-item-card ${isHigh ? "risk-high" : isMed ? "risk-medium" : "risk-low"}`}
                                    >
                                        <div className="hotspot-card-top-row">
                                            <div className="hotspot-risk-badge-wrap">
                                                <span className={`hotspot-risk-tag ${hotspot.risk_level.toLowerCase()}`}>
                                                    {isHigh ? "🚨 HIGH RISK" : isMed ? "⚠️ MEDIUM RISK" : "📍 LOW RISK"}
                                                </span>
                                                <span className="hotspot-score-pill">
                                                    Score: <strong>{hotspot.risk_score}/100</strong>
                                                </span>
                                            </div>

                                            <span className="hotspot-id-tag">{hotspot.id}</span>
                                        </div>

                                        <div className="hotspot-main-info">
                                            <div className="hotspot-title-area">
                                                <h3 className="hotspot-title">
                                                    {hotspot.dominant_category}
                                                </h3>
                                                {hotspot.has_medical_waste && (
                                                    <span className="medical-warning-badge">
                                                        ☣️ Medical Waste Detected ({hotspot.medical_item_count} items)
                                                    </span>
                                                )}
                                            </div>

                                            <div className="hotspot-metric-chips">
                                                <div className="hotspot-chip">
                                                    <span className="chip-label">Reports</span>
                                                    <strong className="chip-val">{hotspot.report_count}</strong>
                                                </div>
                                                <div className="hotspot-chip">
                                                    <span className="chip-label">Unique Dates</span>
                                                    <strong className="chip-val">{hotspot.unique_dates}</strong>
                                                </div>
                                                <div className="hotspot-chip">
                                                    <span className="chip-label">Coordinates</span>
                                                    <strong className="chip-val font-mono">
                                                        {hotspot.latitude.toFixed(4)}, {hotspot.longitude.toFixed(4)}
                                                    </strong>
                                                </div>
                                            </div>

                                            <div className="hotspot-pattern-box">
                                                <div className="pattern-row">
                                                    <Clock size={13} />
                                                    <span><strong>Pattern:</strong> {hotspot.pattern}</span>
                                                </div>
                                                <div className="pattern-row action">
                                                    <Shield size={13} />
                                                    <span><strong>Recommended Action:</strong> {hotspot.recommended_action}</span>
                                                </div>
                                            </div>
                                        </div>

                                        <div className="hotspot-card-actions">
                                            <button
                                                className={`btn-hotspot-map ${selectedHotspotId === hotspot.id ? "active-focus" : ""}`}
                                                onClick={() => {
                                                    if (selectedHotspotId === hotspot.id) {
                                                        setSelectedHotspotId(null);
                                                        setSelectedHotspot(null);
                                                    } else {
                                                        setSelectedHotspotId(hotspot.id);
                                                        setSelectedHotspot(hotspot);
                                                    }
                                                    const el = document.getElementById("admin-map");
                                                    if (el) el.scrollIntoView({ behavior: "smooth" });
                                                }}
                                            >
                                                <MapPin size={14} /> {selectedHotspotId === hotspot.id ? "Focused on Map ✓" : "View on Map"}
                                            </button>

                                            <button
                                                className="btn-hotspot-review"
                                                onClick={() => setSelectedHotspot(hotspot)}
                                            >
                                                <Search size={14} /> Review Reports ({hotspot.report_count})
                                            </button>

                                            <button
                                                className="btn-hotspot-task"
                                                onClick={() => handleCreateInspectionTask(hotspot)}
                                            >
                                                <CheckCircle size={14} /> Create Inspection Task
                                            </button>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </section>

                {/* 3. OPERATIONAL FLEET MAP (HOTSPOT LAYER INTEGRATED) */}
                <section className="admin-map-section" id="admin-map">
                    <div className="map-title-row">
                        <div>
                            <h3>{t("admin.operationalMap", "Operational Fleet Map")}</h3>
                            <p>{t("admin.operationalMapDesc", "Live spatial monitoring of waste sites, illegal dumping danger zones & active driver vehicles.")}</p>
                        </div>
                        <div className="map-legend-group">
                            <span className="legend-chip"><span className="dot high"></span> High Risk</span>
                            <span className="legend-chip"><span className="dot medium"></span> Medium Risk</span>
                            <span className="legend-chip"><span className="dot low"></span> Low Risk</span>
                            <span className="legend-chip">☣️ Medical Hotspot</span>
                            <span className="legend-chip"><span className="dot driver"></span> 🚛 Driver</span>
                        </div>
                    </div>

                    {selectedHotspot && (
                        <div style={{
                            background: "linear-gradient(135deg, rgba(240, 253, 244, 0.95), rgba(220, 252, 231, 0.95))",
                            border: "1.5px solid #86efac",
                            borderRadius: "12px",
                            padding: "10px 14px",
                            margin: "0 0 12px",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            gap: "10px",
                            flexWrap: "wrap"
                        }}>
                            <div style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "13px", color: "#166534" }}>
                                <span style={{ fontSize: "16px" }}>🎯</span>
                                <span>
                                    Focusing on Hotspot: <strong>{selectedHotspot.dominant_category}</strong> ({selectedHotspot.risk_level} Risk • Score {selectedHotspot.risk_score}/100)
                                </span>
                            </div>
                            <button
                                type="button"
                                onClick={() => {
                                    setSelectedHotspot(null);
                                    setSelectedHotspotId(null);
                                }}
                                style={{
                                    background: "#16a34a",
                                    color: "#ffffff",
                                    border: "none",
                                    padding: "6px 12px",
                                    borderRadius: "8px",
                                    fontSize: "12px",
                                    fontWeight: "800",
                                    cursor: "pointer",
                                    display: "flex",
                                    alignItems: "center",
                                    gap: "6px",
                                    boxShadow: "0 2px 6px rgba(22, 163, 74, 0.25)"
                                }}
                            >
                                🗺️ View All Hotspots & Sites
                            </button>
                        </div>
                    )}

                    {processedDrivers.length === 0 && (
                        <div className="map-notice-bar">
                            <Compass size={15} />
                            <span>{t("admin.noActiveDriversNotice", "No active driver GPS signals detected.")}</span>
                        </div>
                    )}

                    <CollectionMap
                        reports={pendingReports}
                        driverLocations={processedDrivers}
                        hotspots={hotspotsList}
                        selectedReportId={selectedReport?.id}
                        selectedDriverId={selectedDriverId}
                        selectedHotspotId={selectedHotspotId}
                        showHotspotsLayer={showHotspotsLayer}
                        onSelectReport={(rep) => {
                            if (selectedReport?.id === rep.id) {
                                setSelectedReport(null);
                            } else {
                                setSelectedReport(rep);
                                setSelectedDriverId(null);
                            }
                        }}
                        onSelectDriver={(drv) => handleInspectDriverRoute(drv)}
                        onSelectHotspot={(hotspot) => {
                            if (selectedHotspotId === hotspot.id) {
                                setSelectedHotspot(null);
                                setSelectedHotspotId(null);
                            } else {
                                setSelectedHotspot(hotspot);
                                setSelectedHotspotId(hotspot.id);
                            }
                        }}
                        onInspectHotspotReports={(hotspot) => setSelectedHotspot(hotspot)}
                        onCreateInspectionTask={(hotspot) => handleCreateInspectionTask(hotspot)}
                        onClearSelection={() => {
                            setSelectedHotspot(null);
                            setSelectedHotspotId(null);
                            setSelectedReport(null);
                            setSelectedDriverId(null);
                        }}
                        routeCoordinates={inspectedRouteData.coordinates}
                        routeStops={inspectedRouteData.stops}
                        height="clamp(320px, 42vh, 520px)"
                    />
                </section>

                {/* 4. COLLECTION / VERIFICATION REPORTS LIST */}
                <section className="admin-verification-section" id="admin-verify">
                    <div className="section-title-row">
                        <div>
                            <h2>
                                {adminFilter === "high" ? "High Priority Reports" : adminFilter === "collected" ? "Awaiting Verification" : adminFilter === "verified" ? "Municipally Verified Archive" : "Pending Verification Reports"}
                            </h2>
                        </div>
                        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                            {unverifiedReports.length > 0 && (
                                <button
                                    type="button"
                                    className="btn-verify-all-header"
                                    onClick={handleVerifyAllReports}
                                    disabled={isVerifyingAll}
                                    title="Verify All Awaiting Reports"
                                >
                                    <CheckCheck size={15} className={isVerifyingAll ? "spin-icon" : ""} />
                                    <span>{isVerifyingAll ? "Verifying All..." : "Verify All Reports"}</span>
                                </button>
                            )}
                            <span className="pending-pill">
                                {displayedReports.length} {adminFilter === "all" ? "Pending" : adminFilter}
                            </span>
                        </div>
                    </div>

                    {displayedReports.length === 0 ? (
                        <div className="empty-reports-panel">
                            <CheckCircle size={44} color="#16a34a" />
                            <h3>All Reports Verified & Clear</h3>
                            <p>There are currently no reports awaiting municipal verification.</p>
                        </div>
                    ) : (
                        <div className="admin-reports-stack">
                            {displayedReports.map((report) => {
                                const isVerified = report.verificationStatus === "verified" || report.status === "verified";
                                const isCollected = report.status === "collected" && !isVerified;

                                return (
                                    <article
                                        className={`admin-report-card ${isVerified ? "is-verified" : (isCollected ? "is-collected" : "is-pending")}`}
                                        key={report.id}
                                    >
                                        {/* Status Header Bar */}
                                        <div className="report-card-top">
                                            <span className={`status-pill ${isVerified ? "verified" : (isCollected ? "collected" : "reported")}`}>
                                                {isVerified ? `✓ ${t("admin.municipallyVerified", "Municipally Verified")}` : (isCollected ? `🚛 ${t("status.collected", "Waste Collected")}` : `⏳ ${t("status.pending", "Pending Verification").toUpperCase()}`)}
                                            </span>
                                            <span className="report-code">{report.id}</span>
                                        </div>

                                        {/* Card Photo */}
                                        {report.image && (
                                            <div className="report-photo-wrap">
                                                <img src={report.image} alt={report.category || "Waste site"} loading="lazy" />
                                                <span className="photo-tag">
                                                    <Camera size={12} /> {t("admin.aiEvidence", "AI Evidence Photo")}
                                                </span>
                                            </div>
                                        )}

                                        {/* Category Name */}
                                        <h3 className="report-category-heading">
                                            {t(`categories.${report.category}`, report.category || "No waste detected")}
                                        </h3>

                                        {/* 2x2 Metric Grid */}
                                        <div className="report-2x2-grid">
                                            <div className="metric-box">
                                                <span className="box-title">{t("myReports.aiSeverity", "AI Severity")}</span>
                                                <strong className={`box-val ${getSeverityClass(report.severity)}`}>
                                                    {t(`status.${report.severity?.toLowerCase() || "low"}`, report.severity || "Low").toUpperCase()}
                                                </strong>
                                            </div>

                                            <div className="metric-box">
                                                <span className="box-title">{t("reportWaste.confidenceScore", "Confidence Score")}</span>
                                                <strong className="box-val">
                                                    {Math.round((report.confidence || 0) * 100)}%
                                                </strong>
                                            </div>

                                            <div className="metric-box">
                                                <span className="box-title">{t("reportWaste.detectedObjects", "Detected Objects")}</span>
                                                <strong className="box-val">
                                                    {report.objectCount ?? 0}
                                                </strong>
                                            </div>

                                            <div className="metric-box">
                                                <span className="box-title">{t("driver.wasteCategory", "Waste Category")}</span>
                                                <strong className="box-val truncate">
                                                    {t(`categories.${report.category}`, report.category || "Waste")}
                                                </strong>
                                            </div>
                                        </div>

                                        {/* TWO-STAGE AI VERIFICATION BREAKDOWN */}
                                        <div style={{
                                            margin: "12px 0",
                                            padding: "12px 14px",
                                            borderRadius: "10px",
                                            background: "#f8faf9",
                                            border: "1px solid #e2ece6",
                                            fontSize: "12px",
                                            display: "flex",
                                            flexDirection: "column",
                                            gap: "8px"
                                        }}>
                                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid #eef3f0", paddingBottom: "6px" }}>
                                                <strong style={{ color: "#0f241d", display: "flex", alignItems: "center", gap: "6px" }}>
                                                    🤖 AI Verification Pipeline
                                                </strong>
                                                <span style={{
                                                    fontSize: "11px",
                                                    fontWeight: "800",
                                                    padding: "2px 8px",
                                                    borderRadius: "12px",
                                                    background: report.verified !== false ? "#dcfce7" : "#fee2e2",
                                                    color: report.verified !== false ? "#15803d" : "#dc2626",
                                                    border: `1px solid ${report.verified !== false ? "#bbf7d0" : "#fecaca"}`
                                                }}>
                                                    {report.verified !== false ? "✓ AI Verified" : "⚠️ Review / No Waste"}
                                                </span>
                                            </div>

                                            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" }}>
                                                <div>
                                                    <span style={{ color: "#64748b", display: "block", fontSize: "11px" }}>OBJECT DETECTION:</span>
                                                    <strong style={{ color: "#1e3a30" }}>
                                                        {report.objectCount ? `${report.objectCount} items` : "No objects"}
                                                        {report.yoloConfidence ? ` (${Math.round(report.yoloConfidence * 100)}%)` : ""}
                                                    </strong>
                                                </div>

                                                <div>
                                                    <span style={{ color: "#64748b", display: "block", fontSize: "11px" }}>STAGE 2 (Scene):</span>
                                                    <strong style={{ color: "#1e3a30" }}>
                                                        {report.sceneType ? report.sceneType.replace(/_/g, " ").toUpperCase() : "Scene Analysis"}
                                                        {report.sceneConfidence ? ` (${report.sceneConfidence}%)` : ""}
                                                    </strong>
                                                </div>
                                            </div>

                                            {report.severityReason && (
                                                <p style={{ margin: "2px 0 0", color: "#52665e", fontSize: "11.5px", lineHeight: "1.4" }}>
                                                    <em>"{report.severityReason}"</em>
                                                </p>
                                            )}
                                        </div>

                                        {/* Clean Metadata Rows */}
                                        <div className="report-meta-rows">
                                            <div className="meta-row-item">
                                                <span className="meta-header">👤 {t("admin.reporter", "Reporter")}</span>
                                                <strong className="meta-content">
                                                    {report.reporterName || report.userId || "Citizen User"}
                                                </strong>
                                            </div>

                                            <div className="meta-row-item">
                                                <span className="meta-header">📍 {t("reportWaste.locationSection", "GPS Location")}</span>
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
                                                <span className="meta-header">🕐 {t("admin.reportedAt", "Reported At")}</span>
                                                <strong className="meta-content">
                                                    {formatDateTime(report.createdAt)}
                                                </strong>
                                            </div>

                                            {report.collectedAt && (
                                                <div className="meta-row-item">
                                                    <span className="meta-header">🚛 {t("admin.collectedAt", "Collected At")}</span>
                                                    <strong className="meta-content">
                                                        {formatDateTime(report.collectedAt)}
                                                    </strong>
                                                </div>
                                            )}

                                            {report.verifiedAt && (
                                                <div className="meta-row-item">
                                                    <span className="meta-header">✓ {t("admin.verifiedAt", "Verified At")}</span>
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
                                                <MapPin size={16} /> {t("admin.viewOnMap", "View on Map")}
                                            </button>

                                            {isVerified ? (
                                                <div className="verified-done-chip">
                                                    <CheckCheck size={16} /> {t("admin.officiallyVerified", "Verified")}
                                                </div>
                                            ) : (
                                                <button
                                                    className="btn-verify-dominant"
                                                    onClick={() => handleVerifyReport(report.id)}
                                                    disabled={verifyingIds.has(report.id) || isVerifyingAll}
                                                >
                                                    {verifyingIds.has(report.id) ? (
                                                        <>
                                                            <RefreshCw size={15} className="spin-icon" /> Verifying...
                                                        </>
                                                    ) : (
                                                        <>
                                                            <FileCheck size={16} /> {t("admin.verifyButton", "Verify Report (+10 pts)")}
                                                        </>
                                                    )}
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
                        <h2>{t("admin.activeDriversFleet", "Active Driver Fleet")}</h2>
                        <span className="online-drivers-pill">{onlineDriversCount} {t("driver.online", "Online")}</span>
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
                                        {driver.status === "Online" ? t("driver.online", "Online") : t("driver.offline", "Offline")}
                                    </span>
                                </div>

                                <div className="driver-pos-info">
                                    <span>GPS: {typeof driver.latitude === "number" ? `${driver.latitude.toFixed(4)}, ${driver.longitude.toFixed(4)}` : "Unavailable"}</span>
                                    <span>{t("admin.lastSeen", "Last Seen")}: {driver.lastSeenSeconds !== null ? `${driver.lastSeenSeconds}s ago` : "N/A"}</span>
                                </div>

                                <button
                                    className="btn-inspect-route"
                                    onClick={() => handleInspectDriverRoute(driver)}
                                >
                                    <Navigation size={15} /> {t("admin.inspectDriverRoute", "Inspect Route")}
                                </button>
                            </div>
                        ))}
                    </div>
                </section>
            </main>

            {/* =========================================================================
                HOTSPOT DETAIL & CLUSTER REPORTS REVIEW MODAL
            ========================================================================= */}
            {selectedHotspot && (
                <div className="hotspot-modal-backdrop" onClick={() => setSelectedHotspot(null)}>
                    <div className="hotspot-modal-container" onClick={(e) => e.stopPropagation()}>
                        <div className="hotspot-modal-header">
                            <div className="modal-title-left">
                                <span className={`modal-risk-pill ${selectedHotspot.risk_level.toLowerCase()}`}>
                                    {selectedHotspot.risk_level === "HIGH" ? "🚨 HIGH RISK" : selectedHotspot.risk_level === "MEDIUM" ? "⚠️ MEDIUM RISK" : "📍 LOW RISK"}
                                </span>
                                <h3>{selectedHotspot.id}: {selectedHotspot.dominant_category}</h3>
                            </div>
                            <button className="modal-close-btn" onClick={() => setSelectedHotspot(null)}>
                                <X size={20} />
                            </button>
                        </div>

                        <div className="hotspot-modal-body">
                            {/* Risk Score Explanation Card */}
                            <div className="explainable-score-card">
                                <div className="score-header-row">
                                    <div>
                                        <h4 style={{ margin: 0, fontSize: "15px", color: "var(--ct-text-main)" }}>
                                            Dumping Risk Score: <strong style={{ color: selectedHotspot.risk_level === "HIGH" ? "#dc2626" : selectedHotspot.risk_level === "MEDIUM" ? "#ea580c" : "#ca8a04" }}>{selectedHotspot.risk_score} / 100</strong>
                                        </h4>
                                        <p style={{ margin: "4px 0 0", fontSize: "12px", color: "#64748b" }}>
                                            Explainable multi-factor scoring calculation (not a black-box model).
                                        </p>
                                    </div>
                                    <div className="score-meter-visual">
                                        <div
                                            className="score-meter-bar"
                                            style={{
                                                width: `${selectedHotspot.risk_score}%`,
                                                background: selectedHotspot.risk_level === "HIGH" ? "linear-gradient(90deg, #f87171, #dc2626)" : selectedHotspot.risk_level === "MEDIUM" ? "linear-gradient(90deg, #fbbf24, #ea580c)" : "linear-gradient(90deg, #86efac, #16a34a)"
                                            }}
                                        />
                                    </div>
                                </div>

                                <div className="score-factors-grid">
                                    <div className="factor-item">
                                        <span className="factor-name">Report Frequency</span>
                                        <strong className="factor-val">+{selectedHotspot.risk_factors?.report_frequency_score || 0} / 25 pts</strong>
                                        <span className="factor-detail">{selectedHotspot.report_count} nearby reports</span>
                                    </div>
                                    <div className="factor-item">
                                        <span className="factor-name">Temporal Recurrence</span>
                                        <strong className="factor-val">+{selectedHotspot.risk_factors?.recurrence_score || 0} / 25 pts</strong>
                                        <span className="factor-detail">{selectedHotspot.unique_dates} unique reporting dates</span>
                                    </div>
                                    <div className="factor-item">
                                        <span className="factor-name">Waste Severity</span>
                                        <strong className="factor-val">+{selectedHotspot.risk_factors?.severity_score || 0} / 20 pts</strong>
                                        <span className="factor-detail">AI severity assessment</span>
                                    </div>
                                    <div className="factor-item">
                                        <span className="factor-name">Hazardous / Medical</span>
                                        <strong className="factor-val">+{selectedHotspot.risk_factors?.hazardous_waste_score || 0} / 25 pts</strong>
                                        <span className="factor-detail">{selectedHotspot.has_medical_waste ? "Biohazard items found" : "Standard waste"}</span>
                                    </div>
                                    <div className="factor-item">
                                        <span className="factor-name">Recency & Speed</span>
                                        <strong className="factor-val">+{selectedHotspot.risk_factors?.recency_score || 0} / 10 pts</strong>
                                        <span className="factor-detail">Recent timeline activity</span>
                                    </div>
                                </div>
                            </div>

                            {/* Medical Alert if present */}
                            {selectedHotspot.has_medical_waste && (
                                <div className="modal-medical-alert">
                                    <div style={{ display: "flex", gap: "8px", alignItems: "flex-start" }}>
                                        <span style={{ fontSize: "20px" }}>☣️</span>
                                        <div>
                                            <strong style={{ color: "#991b1b", display: "block", fontSize: "13px" }}>
                                                Special Medical Waste Pattern Triggered
                                            </strong>
                                            <p style={{ margin: "2px 0 6px", fontSize: "12px", color: "#7f1d1d" }}>
                                                Reports in this geographical cluster repeatedly contained biomedical sharps/gloves/packaging across multiple dates.
                                            </p>
                                            <div style={{ display: "flex", flexWrap: "wrap", gap: "4px" }}>
                                                {selectedHotspot.medical_items?.map((item, i) => (
                                                    <span key={i} className="medical-item-chip">{item}</span>
                                                ))}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            )}

                            {/* Pattern Summary */}
                            <div className="modal-patterns-box">
                                <h4 style={{ margin: "0 0 6px", fontSize: "13px", color: "var(--ct-text-main)" }}>
                                    Detected Recurrence Patterns
                                </h4>
                                <ul style={{ margin: 0, paddingLeft: "20px", fontSize: "12.5px", color: "#475569", lineHeight: "1.6" }}>
                                    {selectedHotspot.patterns_detected?.map((pat, idx) => (
                                        <li key={idx}><strong>{pat}</strong></li>
                                    ))}
                                    <li>Recommended Municipal Action: <em>{selectedHotspot.recommended_action}</em></li>
                                </ul>
                            </div>

                            {/* Itemized Reports in Cluster */}
                            <div className="modal-cluster-reports-section">
                                <h4 style={{ margin: "0 0 10px", fontSize: "14px", color: "var(--ct-text-main)" }}>
                                    All Reports within Cluster ({selectedHotspot.reports_summary?.length || 0})
                                </h4>

                                <div className="modal-reports-list">
                                    {selectedHotspot.reports_summary?.map((rep) => (
                                        <div key={rep.id} className="modal-report-row-card">
                                            <div className="row-left">
                                                {rep.image && <img src={rep.image} alt="Report" className="row-img-thumb" />}
                                                <div>
                                                    <strong style={{ display: "block", fontSize: "13px", color: "var(--ct-text-main)" }}>
                                                        {rep.category}
                                                    </strong>
                                                    <span style={{ fontSize: "11px", color: "#64748b" }}>
                                                        ID: {rep.id} • {formatDateTime(rep.createdAt)}
                                                    </span>
                                                </div>
                                            </div>

                                            <div className="row-right">
                                                <span className={`severity-badge ${rep.severity?.toLowerCase() || "low"}`}>
                                                    {rep.severity} Severity
                                                </span>
                                                <span className={`status-pill-small ${rep.verificationStatus === "verified" ? "verified" : "pending"}`}>
                                                    {rep.verificationStatus}
                                                </span>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>

                        <div className="hotspot-modal-footer">
                            <button
                                className="btn-modal-map"
                                onClick={() => {
                                    setSelectedHotspotId(selectedHotspot.id);
                                    setSelectedHotspot(null);
                                    const el = document.getElementById("admin-map");
                                    if (el) el.scrollIntoView({ behavior: "smooth" });
                                }}
                            >
                                <MapPin size={15} /> Locate Hotspot on Map
                            </button>

                            <button
                                className="btn-modal-dispatch"
                                onClick={() => {
                                    handleCreateInspectionTask(selectedHotspot);
                                    setSelectedHotspot(null);
                                }}
                            >
                                <CheckCircle size={15} /> Create Inspection Task
                            </button>
                        </div>
                    </div>
                </div>
            )}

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
                    <span>{t("admin.navOverview", "Overview")}</span>
                </button>

                <button
                    className={`nav-item ${mobileTab === "hotspots" ? "active" : ""}`}
                    onClick={() => {
                        setMobileTab("hotspots");
                        const el = document.getElementById("admin-hotspots");
                        if (el) el.scrollIntoView({ behavior: "smooth" });
                    }}
                >
                    <Flame size={20} />
                    <span>Hotspots</span>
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
                    <span>{t("admin.navMap", "Map")}</span>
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
                    <span>{t("admin.navDrivers", "Fleet")}</span>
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
                    <span>{t("admin.navVerify", "Verify")}</span>
                </button>
            </nav>
        </div>
    );
}

export default AdminDashboard;
