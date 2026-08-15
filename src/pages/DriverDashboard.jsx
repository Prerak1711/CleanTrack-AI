import React, { useMemo, useState, useEffect, useCallback } from "react";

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
import "./DriverDashboard.css";

import { useAuth } from "../context/AuthContext";
import { supabase } from "../services/supabase";

function DriverDashboard({ onBack = () => { } }) {
    const { currentUser, logout } = useAuth();

    /*
     * ============================================================
     * DRIVER IDENTITY
     * ============================================================
     */
    const driverId =
        currentUser?.uid ||
        currentUser?.email ||
        "driver-1";

    const driverName =
        currentUser?.displayName ||
        currentUser?.name ||
        currentUser?.email?.split("@")[0] ||
        "Driver";

    /*
     * ============================================================
     * REPORT STATE
     * ============================================================
     *
     * localStorage is used only for the initial UI state.
     *
     * The authoritative source is:
     *
     * Driver Dashboard
     *       ↓
     * asyncFetchAllReports()
     *       ↓
     * GET /reports
     *       ↓
     * Render FastAPI
     *       ↓
     * Supabase PostgreSQL
     */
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
    const [mobileTab, setMobileTab] = useState("all");

    /*
     * ============================================================
     * AUTHORITATIVE REPORT SYNC
     * ============================================================
     */
    const syncReports = useCallback(async () => {
        try {
            console.log("DRIVER DASHBOARD: Fetching reports from backend...");

            const latestReports = await asyncFetchAllReports();

            /*
             * IMPORTANT:
             *
             * Do NOT replace valid existing reports with [] because
             * of a temporary network/cache failure.
             *
             * asyncFetchAllReports() is expected to preserve the
             * existing cache when the backend is unavailable.
             */
            if (!Array.isArray(latestReports)) {
                console.warn(
                    "DRIVER DASHBOARD: Backend returned invalid reports:",
                    latestReports
                );
                return;
            }

            console.log(
                `DRIVER DASHBOARD: Received ${latestReports.length} reports`
            );

            console.log(
                "DRIVER DASHBOARD REPORT IDS:",
                latestReports.map((report) => ({
                    id: report?.id,
                    status: report?.status,
                    assignedDriverId: report?.assignedDriverId,
                    category: report?.category,
                }))
            );

            setReports(latestReports);
        } catch (error) {
            /*
             * Never wipe the current dashboard state because of a
             * temporary backend/network error.
             */
            console.error(
                "DRIVER DASHBOARD: Failed to synchronize reports:",
                error
            );
        }
    }, []);

    /*
     * ============================================================
     * INITIAL LOAD + POLLING + EVENTS + REALTIME
     * ============================================================
     */
    useEffect(() => {
        let isMounted = true;
        let realtimeChannel = null;

        const initialSync = async () => {
            try {
                if (!isMounted) return;
                await syncReports();
            } catch (error) {
                console.error(
                    "DRIVER DASHBOARD: Initial report sync failed:",
                    error
                );
            }
        };

        initialSync();

        /*
         * Same-tab / cross-tab localStorage event
         */
        const handleStorageChange = () => {
            console.log(
                "DRIVER DASHBOARD: Storage change detected. Syncing..."
            );
            syncReports();
        };

        /*
         * Custom CleanTrack event
         */
        const handleReportsUpdated = () => {
            console.log(
                "DRIVER DASHBOARD: CleanTrack report update detected. Syncing..."
            );
            syncReports();
        };

        window.addEventListener("storage", handleStorageChange);
        window.addEventListener(
            "cleantrack_reports_updated",
            handleReportsUpdated
        );

        /*
         * Supabase Realtime
         *
         * This is supplementary. The backend GET /reports remains
         * the authoritative read path.
         */
        if (supabase) {
            try {
                realtimeChannel = supabase
                    .channel("driver-reports-changes")
                    .on(
                        "postgres_changes",
                        {
                            event: "*",
                            schema: "public",
                            table: "reports",
                        },
                        (payload) => {
                            console.log(
                                "DRIVER DASHBOARD: Supabase realtime event:",
                                payload?.eventType
                            );

                            syncReports();
                        }
                    )
                    .subscribe((status) => {
                        console.log(
                            "DRIVER DASHBOARD: Realtime status:",
                            status
                        );
                    });
            } catch (error) {
                console.warn(
                    "DRIVER DASHBOARD: Realtime subscription failed:",
                    error
                );
            }
        }

        /*
         * Poll every 5 seconds.
         *
         * This guarantees that a report created from another device
         * will eventually appear even if Supabase realtime isn't
         * available.
         */
        const intervalId = setInterval(() => {
            syncReports();
        }, 5000);

        return () => {
            isMounted = false;

            window.removeEventListener(
                "storage",
                handleStorageChange
            );

            window.removeEventListener(
                "cleantrack_reports_updated",
                handleReportsUpdated
            );

            if (realtimeChannel && supabase) {
                try {
                    supabase.removeChannel(realtimeChannel);
                } catch (error) {
                    console.warn(
                        "DRIVER DASHBOARD: Failed to remove realtime channel:",
                        error
                    );
                }
            }

            clearInterval(intervalId);
        };
    }, [syncReports]);

    /*
     * ============================================================
     * GPS STATE
     * ============================================================
     */
    const [driverLocation, setDriverLocation] = useState(null);
    const [isLocating, setIsLocating] = useState(true);
    const [gpsError, setGpsError] = useState(null);

    /*
     * ============================================================
     * ROUTE STATE
     * ============================================================
     */
    const [routeData, setRouteData] = useState({
        stops: [],
        coordinates: [],
        distanceKm: "0.0",
        durationMin: 0,
        isCalculated: false,
        error: null,
    });

    const [isCalculatingRoute, setIsCalculatingRoute] = useState(false);

    /*
     * ============================================================
     * LIVE GPS TRACKING & HEARTBEAT BROADCAST
     * ============================================================
     */
    useEffect(() => {
        if (!navigator.geolocation) {
            setGpsError(
                "Geolocation is not supported by your browser."
            );
            setIsLocating(false);
            return;
        }

        setIsLocating(true);
        setGpsError(null);

        let latestLoc = null;

        const broadcastLocation = (coords) => {
            const newLocation = {
                driverId,
                driverName,
                latitude: coords.latitude,
                longitude: coords.longitude,
                accuracy: coords.accuracy || null,
                heading: coords.heading || null,
                speed: coords.speed || null,
                updatedAt: new Date().toISOString(),
                isOnline: true,
            };

            latestLoc = newLocation;
            setDriverLocation(newLocation);
            setIsLocating(false);

            // Authoritatively update backend and local storage
            asyncUpdateDriverLocation(driverId, newLocation);
        };

        const watchId = navigator.geolocation.watchPosition(
            (position) => {
                broadcastLocation(position.coords);
            },
            (error) => {
                console.warn(
                    "Driver GPS Notice:",
                    error.message
                );

                setGpsError(
                    "GPS permission denied or unavailable. Map showing report bounds."
                );

                setIsLocating(false);
            },
            {
                enableHighAccuracy: true,
                timeout: 15000,
                maximumAge: 5000,
            }
        );

        // Heartbeat timer: every 15s sends latest presence to backend
        const heartbeatInterval = setInterval(() => {
            if (latestLoc) {
                asyncUpdateDriverLocation(driverId, {
                    ...latestLoc,
                    updatedAt: new Date().toISOString(),
                    isOnline: true,
                });
            }
        }, 15000);

        return () => {
            navigator.geolocation.clearWatch(watchId);
            clearInterval(heartbeatInterval);
            asyncSetDriverOffline(driverId);
        };
    }, [driverId, driverName]);

    /*
     * ============================================================
     * MANUAL REFRESH
     * ============================================================
     *
     * IMPORTANT FIX:
     *
     * Previously this called getAllReports(), which only reads the
     * local cache.
     *
     * It now calls asyncFetchAllReports(), which reaches the backend.
     */
    const refreshReports = async () => {
        if (isRefreshingReports) return;

        setIsRefreshingReports(true);

        try {
            console.log(
                "DRIVER DASHBOARD: Manual refresh requested."
            );

            await syncReports();
        } finally {
            setIsRefreshingReports(false);
        }
    };

    /*
     * ============================================================
     * PENDING REPORTS
     * ============================================================
     *
     * IMPORTANT:
     *
     * A report is pending until it is collected.
     *
     * We intentionally do NOT hide reports because of
     * assignedDriverId here.
     *
     * This prevents a citizen complaint from disappearing from
     * the municipal driver's collection queue simply because
     * another device/user wrote an assignment value.
     */
    const pendingReports = useMemo(() => {
        const priority = {
            High: 3,
            Medium: 2,
            Low: 1,
        };

        return reports
            .filter((report) => {
                if (!report) return false;

                const isNotCollected =
                    report.status !== "collected";

                return isNotCollected;
            })
            .sort(
                (a, b) =>
                    (priority[b?.severity] || 0) -
                    (priority[a?.severity] || 0)
            );
    }, [reports]);

    /*
     * ============================================================
     * DEBUG REPORT COUNTS
     * ============================================================
     */
    const highCount = pendingReports.filter(
        (r) => r.severity === "High"
    ).length;

    const mediumCount = pendingReports.filter(
        (r) => r.severity === "Medium"
    ).length;

    const lowCount = pendingReports.filter(
        (r) => r.severity === "Low"
    ).length;

    /*
     * ============================================================
     * DRIVER STATUS
     * ============================================================
     */
    const driverStatus = getDriverStatus(driverLocation);

    /*
     * ============================================================
     * HAVERSINE DISTANCE
     * ============================================================
     */
    const getHaversineDistanceKm = (
        lat1,
        lon1,
        lat2,
        lon2
    ) => {
        const R = 6371;

        const dLat =
            ((lat2 - lat1) * Math.PI) / 180;

        const dLon =
            ((lon2 - lon1) * Math.PI) / 180;

        const a =
            Math.sin(dLat / 2) *
            Math.sin(dLat / 2) +
            Math.cos((lat1 * Math.PI) / 180) *
            Math.cos((lat2 * Math.PI) / 180) *
            Math.sin(dLon / 2) *
            Math.sin(dLon / 2);

        const c =
            2 *
            Math.atan2(
                Math.sqrt(a),
                Math.sqrt(1 - a)
            );

        return R * c;
    };

    /*
     * ============================================================
     * ROUTE OPTIMIZATION
     * ============================================================
     */
    const handleCalculateRoute = async () => {
        const validPending = pendingReports.filter(
            (report) =>
                typeof report?.location?.latitude ===
                "number" &&
                typeof report?.location?.longitude ===
                "number" &&
                !isNaN(report.location.latitude) &&
                !isNaN(report.location.longitude)
        );

        if (validPending.length === 0) {
            setRouteData({
                stops: [],
                coordinates: [],
                distanceKm: "0.0",
                durationMin: 0,
                isCalculated: true,
                error:
                    "No pending collection reports with valid GPS location.",
            });

            return;
        }

        setIsCalculatingRoute(true);

        const unvisited = [...validPending];
        const orderedStops = [];

        let currentPos =
            driverLocation || {
                latitude:
                    validPending[0].location.latitude,
                longitude:
                    validPending[0].location.longitude,
            };

        while (unvisited.length > 0) {
            let bestIndex = 0;
            let bestScore = Infinity;

            for (let i = 0; i < unvisited.length; i++) {
                const rep = unvisited[i];

                const dist =
                    getHaversineDistanceKm(
                        currentPos.latitude,
                        currentPos.longitude,
                        rep.location.latitude,
                        rep.location.longitude
                    );

                const weight =
                    rep.severity === "High"
                        ? 10
                        : rep.severity === "Medium"
                            ? 3
                            : 1;

                const score = dist / weight;

                if (score < bestScore) {
                    bestScore = score;
                    bestIndex = i;
                }
            }

            const nextStop =
                unvisited.splice(bestIndex, 1)[0];

            orderedStops.push(nextStop);

            currentPos = {
                latitude:
                    nextStop.location.latitude,
                longitude:
                    nextStop.location.longitude,
            };
        }

        const waypoints = [];

        if (driverLocation) {
            waypoints.push(
                `${driverLocation.longitude},${driverLocation.latitude}`
            );
        }

        orderedStops.forEach((stop) => {
            waypoints.push(
                `${stop.location.longitude},${stop.location.latitude}`
            );
        });

        const osrmUrl =
            `https://router.project-osrm.org/route/v1/driving/` +
            `${waypoints.join(";")}` +
            `?overview=full&geometries=geojson`;

        try {
            const controller =
                new AbortController();

            const timeoutId = setTimeout(
                () => controller.abort(),
                8000
            );

            const response = await fetch(
                osrmUrl,
                {
                    signal: controller.signal,
                }
            );

            clearTimeout(timeoutId);

            if (!response.ok) {
                throw new Error(
                    `OSRM API status ${response.status}`
                );
            }

            const data = await response.json();

            if (
                data.code === "Ok" &&
                data.routes &&
                data.routes.length > 0
            ) {
                const route = data.routes[0];

                const leafletCoords =
                    route.geometry.coordinates.map(
                        ([lon, lat]) => [lat, lon]
                    );

                const distKm = (
                    route.distance / 1000
                ).toFixed(1);

                const durMin = Math.round(
                    route.duration / 60
                );

                setRouteData({
                    stops: orderedStops,
                    coordinates: leafletCoords,
                    distanceKm: distKm,
                    durationMin: durMin,
                    isCalculated: true,
                    error: null,
                });
            } else {
                throw new Error(
                    "OSRM response not ok"
                );
            }
        } catch (err) {
            console.warn(
                "OSRM routing fallback:",
                err.message
            );

            const fallbackCoords = [];

            if (driverLocation) {
                fallbackCoords.push([
                    driverLocation.latitude,
                    driverLocation.longitude,
                ]);
            }

            orderedStops.forEach((stop) => {
                fallbackCoords.push([
                    stop.location.latitude,
                    stop.location.longitude,
                ]);
            });

            let totalDist = 0;

            for (
                let i = 0;
                i < fallbackCoords.length - 1;
                i++
            ) {
                totalDist +=
                    getHaversineDistanceKm(
                        fallbackCoords[i][0],
                        fallbackCoords[i][1],
                        fallbackCoords[i + 1][0],
                        fallbackCoords[i + 1][1]
                    );
            }

            setRouteData({
                stops: orderedStops,
                coordinates: fallbackCoords,
                distanceKm:
                    totalDist.toFixed(1),
                durationMin:
                    Math.round(totalDist * 2.5),
                isCalculated: true,
                error:
                    "OSRM server unavailable. Showing direct route path.",
            });
        } finally {
            setIsCalculatingRoute(false);
        }
    };

    /*
     * ============================================================
     * RECALCULATE ROUTE WHEN REPORT COUNT CHANGES
     * ============================================================
     */
    useEffect(() => {
        if (routeData.isCalculated) {
            handleCalculateRoute();
        }

        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [pendingReports.length]);

    /*
     * ============================================================
     * MARK REPORT COLLECTED
     * ============================================================
     */
    const handleMarkCollected = async (
        reportId
    ) => {
        try {
            console.log("[COLLECT DEBUG] Driver marked report collected:", reportId);
            await asyncMarkReportCollected(reportId);

            /*
             * Re-fetch from authoritative backend.
             */
            await syncReports();

            setSelectedReport(null);
        } catch (error) {
            console.error(
                "[COLLECT DEBUG] Failed to mark report collected:",
                error
            );

            alert(
                "Could not update this report. Please check your connection."
            );
        }
    };

    /*
     * ============================================================
     * OPEN MAP LOCATION
     * ============================================================
     */
    const openLocation = (report) => {
        const latitude =
            report?.location?.latitude;

        const longitude =
            report?.location?.longitude;

        if (
            typeof latitude !== "number" ||
            typeof longitude !== "number"
        ) {
            alert(
                "GPS location is not available for this report."
            );
            return;
        }

        const mapsUrl =
            `https://www.google.com/maps?q=${latitude},${longitude}`;

        window.open(
            mapsUrl,
            "_blank",
            "noopener,noreferrer"
        );
    };

    /*
     * ============================================================
     * DATE FORMATTER
     * ============================================================
     */
    const formatDate = (date) => {
        if (!date) return "Unknown";

        try {
            return new Date(
                date
            ).toLocaleString();
        } catch {
            return "Unknown";
        }
    };

    /*
     * ============================================================
     * SEVERITY CLASS
     * ============================================================
     */
    const getSeverityClass = (
        severity
    ) => {
        switch (severity) {
            case "High":
                return "high";

            case "Medium":
                return "medium";

            default:
                return "low";
        }
    };

    /*
     * ============================================================
     * DASHBOARD
     * ============================================================
     */
    return (
        <div className="driver-page">

            {/* HEADER */}
            <header className="driver-header">

                <button
                    className="back-button"
                    onClick={onBack}
                >
                    <ArrowLeft size={20} />
                    Back
                </button>

                <div className="driver-title">
                    <div className="truck-icon">
                        <Truck size={26} />
                    </div>

                    <div>
                        <h1>
                            Municipal Operations & Driver Portal
                        </h1>

                        <p>
                            CleanTrack AI Fleet Management
                            (ID: {driverId})
                        </p>
                    </div>
                </div>

                <div className="driver-header-right">

                    <button
                        className="refresh-button"
                        onClick={refreshReports}
                        disabled={
                            isRefreshingReports
                        }
                        title="Refresh reports"
                    >
                        <RefreshCw
                            size={18}
                            className={
                                isRefreshingReports
                                    ? "spin-icon"
                                    : ""
                            }
                        />
                    </button>

                    <div
                        className={`driver-status ${(
                            driverStatus ||
                            "Offline"
                        ).toLowerCase()
                            }`}
                    >
                        <span className="status-dot"></span>

                        {isLocating
                            ? "Locating..."
                            : driverStatus ||
                            "Offline"}
                    </div>

                    {currentUser && (
                        <div
                            style={{
                                display:
                                    "flex",
                                alignItems:
                                    "center",
                                gap: "8px",
                                marginLeft:
                                    "8px",
                            }}
                        >
                            <span
                                style={{
                                    fontSize:
                                        "12px",
                                    fontWeight:
                                        "700",
                                    color:
                                        "#0284c7",
                                    background:
                                        "#e0f2fe",
                                    border:
                                        "1px solid #bae6fd",
                                    padding:
                                        "4px 10px",
                                    borderRadius:
                                        "16px",
                                }}
                            >
                                🚚{" "}
                                {currentUser.name ||
                                    currentUser.email ||
                                    "Driver"}{" "}
                                (Municipal)
                            </span>

                            <button
                                onClick={logout}
                                style={{
                                    padding:
                                        "6px 12px",
                                    borderRadius:
                                        "16px",
                                    background:
                                        "#f1f5f9",
                                    border:
                                        "1px solid #cbd5e1",
                                    color:
                                        "#334155",
                                    fontSize:
                                        "12px",
                                    fontWeight:
                                        "700",
                                    cursor:
                                        "pointer",
                                }}
                            >
                                Logout
                            </button>
                        </div>
                    )}
                </div>
            </header>

            {/* MAIN */}
            <main className="driver-content">

                {/* WELCOME */}
                <section className="welcome-card">
                    <div>
                        <div className="welcome-label">
                            <Radio size={15} />
                            LIVE GPS BROADCAST ACTIVE (
                            {driverId})
                        </div>

                        <h2>
                            Today's Collection Overview
                        </h2>

                        <p>
                            Real-time location sharing
                            with Admin Dashboard & AI
                            road routing.
                        </p>
                    </div>

                    <Truck
                        className="welcome-truck"
                        size={58}
                    />
                </section>

                {/* STATS */}
                <section className="stats-grid">

                    <div className="stat-card high-card">
                        <div className="stat-icon">
                            <AlertTriangle size={24} />
                        </div>

                        <div>
                            <span>
                                High Priority
                            </span>

                            <strong>
                                {highCount}
                            </strong>
                        </div>
                    </div>

                    <div className="stat-card medium-card">
                        <div className="stat-icon">
                            <Clock size={24} />
                        </div>

                        <div>
                            <span>
                                Medium Priority
                            </span>

                            <strong>
                                {mediumCount}
                            </strong>
                        </div>
                    </div>

                    <div className="stat-card low-card">
                        <div className="stat-icon">
                            <CheckCircle size={24} />
                        </div>

                        <div>
                            <span>
                                Low Priority
                            </span>

                            <strong>
                                {lowCount}
                            </strong>
                        </div>
                    </div>

                </section>

                {/* MAP */}
                <section className="map-section-wrapper">

                    <div className="map-section-header">

                        <div>
                            <h2>
                                Built-in Collection Map
                            </h2>

                            <p>
                                Interactive real-time map
                                displaying driver position
                                & AI prioritized waste
                                sites.
                            </p>
                        </div>

                        <div className="map-legend">
                            <span className="legend-item">
                                <span className="legend-dot high"></span>
                                High
                            </span>

                            <span className="legend-item">
                                <span className="legend-dot medium"></span>
                                Medium
                            </span>

                            <span className="legend-item">
                                <span className="legend-dot low"></span>
                                Low
                            </span>

                            <span className="legend-item">
                                <span className="legend-dot driver"></span>
                                🚛 Driver
                            </span>
                        </div>

                    </div>

                    {gpsError && (
                        <div className="gps-alert-banner">
                            <Compass size={16} />
                            <span>
                                {gpsError}
                            </span>
                        </div>
                    )}

                    <CollectionMap
                        reports={pendingReports}
                        driverLocation={
                            driverLocation
                        }
                        selectedReportId={
                            selectedReport?.id
                        }
                        onSelectReport={(report) =>
                            setSelectedReport(
                                report
                            )
                        }
                        routeCoordinates={
                            routeData.coordinates
                        }
                        routeStops={
                            routeData.stops
                        }
                    />

                </section>

                {/* ROUTE */}
                <section className="route-control-card">

                    <div className="route-control-header">

                        <div>
                            <h3>
                                Optimized Collection Route
                            </h3>

                            <p className="route-stats-summary">
                                {routeData.isCalculated ? (
                                    <>
                                        <strong>
                                            {
                                                routeData
                                                    .stops
                                                    .length
                                            }
                                        </strong>{" "}
                                        reports •{" "}
                                        <strong>
                                            {
                                                routeData.distanceKm
                                            }{" "}
                                            km
                                        </strong>{" "}
                                        • ~
                                        <strong>
                                            {
                                                routeData.durationMin
                                            }{" "}
                                            min
                                        </strong>
                                    </>
                                ) : (
                                    <>
                                        AI-optimized
                                        sequence based on
                                        severity priority
                                        and shortest road
                                        distance.
                                    </>
                                )}
                            </p>
                        </div>

                        <button
                            className="start-route-button"
                            onClick={
                                handleCalculateRoute
                            }
                            disabled={
                                isCalculatingRoute ||
                                pendingReports.length ===
                                0
                            }
                        >
                            {isCalculatingRoute ? (
                                <>
                                    <RefreshCw
                                        size={18}
                                        className="spin-icon"
                                    />
                                    Calculating Route...
                                </>
                            ) : (
                                <>
                                    <Play size={18} />
                                    START COLLECTION ROUTE
                                </>
                            )}
                        </button>

                    </div>

                    {routeData.error && (
                        <div className="route-notice-banner">
                            <AlertTriangle size={15} />

                            <span>
                                {routeData.error}
                            </span>
                        </div>
                    )}

                    {routeData.stops.length >
                        0 && (
                            <div className="route-stops-container">

                                <span className="stops-label">
                                    Collection Order:
                                </span>

                                <div className="route-stops-grid">

                                    {routeData.stops.map(
                                        (
                                            stop,
                                            index
                                        ) => {
                                            const isSelected =
                                                selectedReport?.id ===
                                                stop.id;

                                            const severitySymbol =
                                                stop.severity ===
                                                    "High"
                                                    ? "🔴"
                                                    : stop.severity ===
                                                        "Medium"
                                                        ? "🟠"
                                                        : "🟢";

                                            return (
                                                <div
                                                    key={
                                                        stop.id ||
                                                        index
                                                    }
                                                    className={`route-stop-chip ${(
                                                        stop.severity ||
                                                        "Low"
                                                    ).toLowerCase()} ${isSelected
                                                        ? "active"
                                                        : ""
                                                        }`}
                                                    onClick={() =>
                                                        setSelectedReport(
                                                            stop
                                                        )
                                                    }
                                                >
                                                    <span className="stop-number">
                                                        #
                                                        {index +
                                                            1}
                                                    </span>

                                                    <span className="stop-severity">
                                                        {
                                                            severitySymbol
                                                        }
                                                    </span>

                                                    <span className="stop-id">
                                                        {
                                                            stop.id
                                                        }
                                                    </span>

                                                    <span className="stop-category">
                                                        —{" "}
                                                        {stop.category ||
                                                            "Waste"}
                                                    </span>
                                                </div>
                                            );
                                        }
                                    )}

                                </div>
                            </div>
                        )}

                </section>

                {/* REPORTS */}
                <section className="reports-section">

                    <div className="section-heading">

                        <div>
                            <h2>
                                Collection Requests
                            </h2>

                            <p>
                                Reports automatically
                                prioritized by AI
                                severity.
                            </p>
                        </div>

                        <span className="report-count">
                            {pendingReports.length}{" "}
                            pending
                        </span>

                    </div>

                    {/* EMPTY */}
                    {pendingReports.length ===
                        0 ? (
                        <div className="empty-state">

                            <CheckCircle size={54} />

                            <h3>
                                All Clear!
                            </h3>

                            <p>
                                There are currently
                                no pending collection
                                requests.
                            </p>

                            <button
                                className="empty-refresh-button"
                                onClick={
                                    refreshReports
                                }
                                disabled={
                                    isRefreshingReports
                                }
                            >
                                <RefreshCw
                                    size={17}
                                    className={
                                        isRefreshingReports
                                            ? "spin-icon"
                                            : ""
                                    }
                                />

                                {isRefreshingReports
                                    ? "Refreshing..."
                                    : "Refresh"}
                            </button>

                        </div>
                    ) : (

                        /* REPORT LIST */
                        <div className="reports-list">

                            {pendingReports.map(
                                (
                                    report,
                                    index
                                ) => (
                                    <article
                                        className="report-card"
                                        key={
                                            report.id ||
                                            index
                                        }
                                    >

                                        {/* TOP */}
                                        <div className="report-top">

                                            <div className="report-title-area">

                                                <span
                                                    className={`severity-badge ${getSeverityClass(
                                                        report.severity
                                                    )}`}
                                                >
                                                    {report.severity ||
                                                        "Low"}{" "}
                                                    Severity
                                                </span>

                                                <h3>
                                                    {report.category ||
                                                        "Unknown Waste"}
                                                </h3>

                                                <p className="report-number">
                                                    Report ID:{" "}
                                                    {
                                                        report.id
                                                    }
                                                </p>

                                            </div>

                                            <div className="report-date">
                                                <Clock
                                                    size={
                                                        15
                                                    }
                                                />

                                                {formatDate(
                                                    report.createdAt
                                                )}
                                            </div>

                                        </div>

                                        {/* BODY */}
                                        <div className="report-body">

                                            {report.image && (
                                                <div className="report-photo">

                                                    <img
                                                        src={
                                                            report.image
                                                        }
                                                        alt="Reported waste"
                                                        loading="lazy"
                                                    />

                                                    <div className="photo-label">
                                                        <Camera
                                                            size={
                                                                14
                                                            }
                                                        />
                                                        Citizen Photo
                                                    </div>

                                                </div>
                                            )}

                                            <div className="report-information">

                                                <div className="information-row">

                                                    <div className="information-icon">
                                                        <MapPin
                                                            size={
                                                                18
                                                            }
                                                        />
                                                    </div>

                                                    <div>
                                                        <span>
                                                            GPS Location
                                                        </span>

                                                        <strong>
                                                            {typeof report
                                                                .location
                                                                ?.latitude ===
                                                                "number"
                                                                ? report.location.latitude.toFixed(
                                                                    6
                                                                )
                                                                : "N/A"}
                                                            ,{" "}
                                                            {typeof report
                                                                .location
                                                                ?.longitude ===
                                                                "number"
                                                                ? report.location.longitude.toFixed(
                                                                    6
                                                                )
                                                                : "N/A"}
                                                        </strong>
                                                    </div>

                                                </div>

                                                <div className="information-row">

                                                    <div className="information-icon">
                                                        <Package
                                                            size={
                                                                18
                                                            }
                                                        />
                                                    </div>

                                                    <div>
                                                        <span>
                                                            Waste Category
                                                        </span>

                                                        <strong>
                                                            {report.category ||
                                                                "Unknown"}
                                                        </strong>
                                                    </div>

                                                </div>

                                                <div className="information-row">

                                                    <div className="information-icon">
                                                        <Target
                                                            size={
                                                                18
                                                            }
                                                        />
                                                    </div>

                                                    <div>
                                                        <span>
                                                            Objects Detected
                                                        </span>

                                                        <strong>
                                                            {
                                                                report.objectCount
                                                            }
                                                        </strong>
                                                    </div>

                                                </div>

                                                <div className="information-row">

                                                    <div className="information-icon">
                                                        <Target
                                                            size={
                                                                18
                                                            }
                                                        />
                                                    </div>

                                                    <div>
                                                        <span>
                                                            AI Confidence
                                                        </span>

                                                        <strong>
                                                            {Math.round(
                                                                (report.confidence ||
                                                                    0) *
                                                                100
                                                            )}
                                                            %
                                                        </strong>
                                                    </div>

                                                </div>

                                            </div>

                                        </div>

                                        {/* AI REASON */}
                                        <div
                                            className={`ai-reason ${getSeverityClass(
                                                report.severity
                                            )}`}
                                        >

                                            <div className="ai-reason-title">
                                                <AlertTriangle
                                                    size={
                                                        16
                                                    }
                                                />

                                                AI Severity
                                                Assessment
                                            </div>

                                            <p>
                                                {report.severityReason ||
                                                    "AI-generated severity assessment."}
                                            </p>

                                        </div>

                                        {/* ACTIONS */}
                                        <div className="report-actions">

                                            <button
                                                className="location-button"
                                                onClick={() =>
                                                    openLocation(
                                                        report
                                                    )
                                                }
                                            >
                                                <Navigation
                                                    size={
                                                        18
                                                    }
                                                />

                                                View Location
                                            </button>

                                            <button
                                                className="details-button"
                                                onClick={() =>
                                                    setSelectedReport(
                                                        report
                                                    )
                                                }
                                            >
                                                View Details
                                            </button>

                                            <button
                                                className="collect-button"
                                                onClick={() =>
                                                    handleMarkCollected(
                                                        report.id
                                                    )
                                                }
                                            >
                                                <CheckCircle
                                                    size={
                                                        18
                                                    }
                                                />

                                                Mark Collected
                                            </button>

                                        </div>

                                    </article>
                                )
                            )}

                        </div>
                    )}

                </section>

            </main>

            {/* DETAIL MODAL */}
            {selectedReport && (
                <div
                    className="modal-overlay"
                    onClick={() =>
                        setSelectedReport(null)
                    }
                >

                    <div
                        className="report-modal"
                        onClick={(event) =>
                            event.stopPropagation()
                        }
                    >

                        <div className="modal-header">

                            <div>

                                <span
                                    className={`severity-badge ${getSeverityClass(
                                        selectedReport.severity
                                    )}`}
                                >
                                    {
                                        selectedReport.severity
                                    }{" "}
                                    Severity
                                </span>

                                <h2>
                                    Report Details
                                </h2>

                            </div>

                            <button
                                className="modal-close"
                                onClick={() =>
                                    setSelectedReport(
                                        null
                                    )
                                }
                            >
                                ×
                            </button>

                        </div>

                        {selectedReport.image && (
                            <img
                                className="modal-image"
                                src={
                                    selectedReport.image
                                }
                                alt="Reported waste"
                            />
                        )}

                        <div className="modal-details">

                            <div>
                                <span>
                                    Report ID
                                </span>

                                <strong>
                                    {
                                        selectedReport.id
                                    }
                                </strong>
                            </div>

                            <div>
                                <span>
                                    Waste Category
                                </span>

                                <strong>
                                    {
                                        selectedReport.category
                                    }
                                </strong>
                            </div>

                            <div>
                                <span>
                                    AI Confidence
                                </span>

                                <strong>
                                    {Math.round(
                                        (
                                            selectedReport.confidence ||
                                            0
                                        ) * 100
                                    )}
                                    %
                                </strong>
                            </div>

                            <div>
                                <span>
                                    Objects Detected
                                </span>

                                <strong>
                                    {
                                        selectedReport.objectCount ||
                                        0
                                    }
                                </strong>
                            </div>

                            <div>
                                <span>
                                    Latitude
                                </span>

                                <strong>
                                    {
                                        selectedReport
                                            .location
                                            ?.latitude
                                    }
                                </strong>
                            </div>

                            <div>
                                <span>
                                    Longitude
                                </span>

                                <strong>
                                    {
                                        selectedReport
                                            .location
                                            ?.longitude
                                    }
                                </strong>
                            </div>

                            <div className="modal-full">
                                <span>
                                    AI Severity Reason
                                </span>

                                <strong>
                                    {
                                        selectedReport.severityReason ||
                                        "No reason available."
                                    }
                                </strong>
                            </div>

                        </div>

                        <div className="modal-actions">

                            <button
                                className="location-button"
                                onClick={() =>
                                    openLocation(
                                        selectedReport
                                    )
                                }
                            >
                                <Navigation
                                    size={18}
                                />
                                Open in Maps
                            </button>

                            <button
                                className="collect-button"
                                onClick={() =>
                                    handleMarkCollected(
                                        selectedReport.id
                                    )
                                }
                            >
                                <CheckCircle
                                    size={18}
                                />
                                Mark Collected
                            </button>

                        </div>

                    </div>

                </div>
            )}

            {/* MOBILE BOTTOM NAVIGATION */}
            <nav className="mobile-bottom-nav">
                <button
                    className={`nav-item ${mobileTab === "all" ? "active" : ""}`}
                    onClick={() => {
                        setMobileTab("all");
                        window.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                >
                    <LayoutDashboard size={20} />
                    <span>Home</span>
                </button>
                <button
                    className={`nav-item ${mobileTab === "tasks" ? "active" : ""}`}
                    onClick={() => {
                        setMobileTab("tasks");
                        const el = document.querySelector(".reports-section");
                        if (el) el.scrollIntoView({ behavior: "smooth" });
                    }}
                >
                    <ListTodo size={20} />
                    <span>Tasks ({pendingReports.length})</span>
                </button>
                <button
                    className={`nav-item ${mobileTab === "map" ? "active" : ""}`}
                    onClick={() => {
                        setMobileTab("map");
                        const el = document.querySelector(".map-section-wrapper");
                        if (el) el.scrollIntoView({ behavior: "smooth" });
                    }}
                >
                    <MapIcon size={20} />
                    <span>Map</span>
                </button>
                <button
                    className={`nav-item ${mobileTab === "route" ? "active" : ""}`}
                    onClick={() => {
                        setMobileTab("route");
                        const el = document.querySelector(".route-control-card");
                        if (el) el.scrollIntoView({ behavior: "smooth" });
                    }}
                >
                    <Navigation size={20} />
                    <span>Route</span>
                </button>
            </nav>

        </div>
    );
}

export default DriverDashboard;