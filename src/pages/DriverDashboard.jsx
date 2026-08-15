import React, { useMemo, useState, useEffect } from "react";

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
} from "lucide-react";

import {
    getAllReports,
    asyncFetchAllReports,
    markReportCollected,
} from "../utils/reportStorage";

import {
    saveDriverLocation,
    getDriverStatus,
} from "../utils/driverLocationStorage";

import CollectionMap from "../components/CollectionMap";
import "./DriverDashboard.css";

import { useAuth } from "../context/AuthContext";
import { supabase } from "../services/supabase";

function DriverDashboard({ onBack = () => {} }) {
    const { currentUser, logout } = useAuth();
    const [reports, setReports] = useState(() => getAllReports());
    const [selectedReport, setSelectedReport] = useState(null);

    // Sync reports from Supabase/Backend
    useEffect(() => {
        const syncData = async () => {
            const latestReports = await asyncFetchAllReports();
            setReports(latestReports);
        };

        syncData();
        window.addEventListener("storage", syncData);
        window.addEventListener("cleantrack_reports_updated", syncData);

        let realtimeChannel = null;
        if (supabase) {
            realtimeChannel = supabase
                .channel("driver-reports-changes")
                .on(
                    "postgres_changes",
                    { event: "*", schema: "public", table: "reports" },
                    () => {
                        syncData();
                    }
                )
                .subscribe();
        }

        const intervalId = setInterval(syncData, 5000);

        return () => {
            window.removeEventListener("storage", syncData);
            window.removeEventListener("cleantrack_reports_updated", syncData);
            if (realtimeChannel && supabase) {
                supabase.removeChannel(realtimeChannel);
            }
            clearInterval(intervalId);
        };
    }, []);

    // Driver Identity (Bound to Authenticated Firebase User)
    const driverId = currentUser?.uid || currentUser?.email || "driver-1";

    // GPS & Live Location State
    const [driverLocation, setDriverLocation] = useState(null);
    const [isLocating, setIsLocating] = useState(true);
    const [gpsError, setGpsError] = useState(null);

    // Route State
    const [routeData, setRouteData] = useState({
        stops: [],
        coordinates: [],
        distanceKm: "0.0",
        durationMin: 0,
        isCalculated: false,
        error: null,
    });
    const [isCalculatingRoute, setIsCalculatingRoute] = useState(false);


    // --------------------------------------------------
    // LIVE CONTINUOUS GPS LOCATION TRACKING (watchPosition)
    // --------------------------------------------------

    useEffect(() => {
        if (!navigator.geolocation) {
            setGpsError("Geolocation is not supported by your browser.");
            setIsLocating(false);
            return;
        }

        setIsLocating(true);
        setGpsError(null);

        const watchId = navigator.geolocation.watchPosition(
            (position) => {
                const newLocation = {
                    driverId,
                    latitude: position.coords.latitude,
                    longitude: position.coords.longitude,
                    updatedAt: new Date().toISOString(),
                };

                setDriverLocation(newLocation);
                setIsLocating(false);

                // Save to shared localStorage for Admin Dashboard
                saveDriverLocation(driverId, newLocation);
            },
            (error) => {
                console.warn("Driver GPS Notice:", error.message);
                setGpsError("GPS permission denied or unavailable. Map showing report bounds.");
                setIsLocating(false);
            },
            { enableHighAccuracy: true, timeout: 15000, maximumAge: 5000 }
        );

        return () => {
            navigator.geolocation.clearWatch(watchId);
        };
    }, [driverId]);


    // --------------------------------------------------
    // REFRESH REPORTS
    // --------------------------------------------------

    const refreshReports = () => {
        const latestReports = getAllReports();
        setReports(latestReports);
    };


    // --------------------------------------------------
    // PENDING REPORTS
    // --------------------------------------------------

    const pendingReports = useMemo(() => {
        const priority = {
            High: 3,
            Medium: 2,
            Low: 1,
        };

        return reports
            .filter((report) => {
                const isNotCollected = report.status !== "collected";
                const isAssigned = !report.assignedDriverId || report.assignedDriverId === driverId;
                return isNotCollected && isAssigned;
            })
            .sort(
                (a, b) =>
                    (priority[b.severity] || 0) - (priority[a.severity] || 0)
            );
    }, [reports, driverId]);


    // --------------------------------------------------
    // COUNTS
    // --------------------------------------------------

    const highCount = pendingReports.filter((r) => r.severity === "High").length;
    const mediumCount = pendingReports.filter((r) => r.severity === "Medium").length;
    const lowCount = pendingReports.filter((r) => r.severity === "Low").length;

    // Driver Status
    const driverStatus = getDriverStatus(driverLocation);


    // --------------------------------------------------
    // HAVERSINE DISTANCE HELPER (KM)
    // --------------------------------------------------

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


    // --------------------------------------------------
    // ROUTE OPTIMIZATION & OSRM API
    // --------------------------------------------------

    const handleCalculateRoute = async () => {
        const validPending = pendingReports.filter(
            (r) =>
                typeof r?.location?.latitude === "number" &&
                typeof r?.location?.longitude === "number" &&
                !isNaN(r.location.latitude) &&
                !isNaN(r.location.longitude)
        );

        if (validPending.length === 0) {
            setRouteData({
                stops: [],
                coordinates: [],
                distanceKm: "0.0",
                durationMin: 0,
                isCalculated: true,
                error: "No pending collection reports with valid GPS location.",
            });
            return;
        }

        setIsCalculatingRoute(true);

        // Heuristic greedy route: severity weight + proximity
        const unvisited = [...validPending];
        const orderedStops = [];

        let currentPos = driverLocation || {
            latitude: validPending[0].location.latitude,
            longitude: validPending[0].location.longitude,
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
                // Weight: High=10, Medium=3, Low=1
                const weight = rep.severity === "High" ? 10 : (rep.severity === "Medium" ? 3 : 1);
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

        // Prepare OSRM URL (LON,LAT ordering)
        const waypoints = [];
        if (driverLocation) {
            waypoints.push(`${driverLocation.longitude},${driverLocation.latitude}`);
        }
        orderedStops.forEach((stop) => {
            waypoints.push(`${stop.location.longitude},${stop.location.latitude}`);
        });

        const osrmUrl = `https://router.project-osrm.org/route/v1/driving/${waypoints.join(
            ";"
        )}?overview=full&geometries=geojson`;

        try {
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 8000);

            const response = await fetch(osrmUrl, { signal: controller.signal });
            clearTimeout(timeoutId);

            if (!response.ok) {
                throw new Error(`OSRM API status ${response.status}`);
            }

            const data = await response.json();

            if (data.code === "Ok" && data.routes && data.routes.length > 0) {
                const route = data.routes[0];
                const leafletCoords = route.geometry.coordinates.map(([lon, lat]) => [lat, lon]);
                const distKm = (route.distance / 1000).toFixed(1);
                const durMin = Math.round(route.duration / 60);

                setRouteData({
                    stops: orderedStops,
                    coordinates: leafletCoords,
                    distanceKm: distKm,
                    durationMin: durMin,
                    isCalculated: true,
                    error: null,
                });
            } else {
                throw new Error("OSRM response not ok");
            }
        } catch (err) {
            console.warn("OSRM routing fallback:", err.message);

            // Fallback straight line route
            const fallbackCoords = [];
            if (driverLocation) {
                fallbackCoords.push([driverLocation.latitude, driverLocation.longitude]);
            }
            orderedStops.forEach((stop) => {
                fallbackCoords.push([stop.location.latitude, stop.location.longitude]);
            });

            let totalDist = 0;
            for (let i = 0; i < fallbackCoords.length - 1; i++) {
                totalDist += getHaversineDistanceKm(
                    fallbackCoords[i][0],
                    fallbackCoords[i][1],
                    fallbackCoords[i + 1][0],
                    fallbackCoords[i + 1][1]
                );
            }

            setRouteData({
                stops: orderedStops,
                coordinates: fallbackCoords,
                distanceKm: totalDist.toFixed(1),
                durationMin: Math.round(totalDist * 2.5),
                isCalculated: true,
                error: "OSRM server unavailable. Showing direct route path.",
            });
        } finally {
            setIsCalculatingRoute(false);
        }
    };


    // Recalculate route if pending reports change while route is active
    useEffect(() => {
        if (routeData.isCalculated) {
            handleCalculateRoute();
        }
    }, [pendingReports.length]);


    // --------------------------------------------------
    // MARK COLLECTED
    // --------------------------------------------------

    const handleMarkCollected = async (reportId) => {
        const updatedReport = markReportCollected(reportId);

        if (!updatedReport) {
            alert("Could not update this report.");
            return;
        }

        const latest = await asyncFetchAllReports();
        setReports(latest);
        setSelectedReport(null);
    };


    // --------------------------------------------------
    // OPEN EXTERNAL MAP
    // --------------------------------------------------

    const openLocation = (report) => {
        const latitude = report?.location?.latitude;
        const longitude = report?.location?.longitude;

        if (typeof latitude !== "number" || typeof longitude !== "number") {
            alert("GPS location is not available for this report.");
            return;
        }

        const mapsUrl = `https://www.google.com/maps?q=${latitude},${longitude}`;
        window.open(mapsUrl, "_blank", "noopener,noreferrer");
    };


    // --------------------------------------------------
    // FORMAT DATE
    // --------------------------------------------------

    const formatDate = (date) => {
        if (!date) return "Unknown";
        try {
            return new Date(date).toLocaleString();
        } catch {
            return "Unknown";
        }
    };


    // --------------------------------------------------
    // SEVERITY CLASS
    // --------------------------------------------------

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


    // --------------------------------------------------
    // DASHBOARD RENDER
    // --------------------------------------------------

    return (
        <div className="driver-page">

            {/* ==========================================
                HEADER
            ========================================== */}

            <header className="driver-header">
                <button className="back-button" onClick={onBack}>
                    <ArrowLeft size={20} />
                    Back
                </button>

                <div className="driver-title">
                    <div className="truck-icon">
                        <Truck size={26} />
                    </div>
                    <div>
                        <h1>Municipal Operations & Driver Portal</h1>
                        <p>CleanTrack AI Fleet Management (ID: {driverId})</p>
                    </div>
                </div>

                <div className="driver-header-right">
                    <button
                        className="refresh-button"
                        onClick={refreshReports}
                        title="Refresh reports"
                    >
                        <RefreshCw size={18} />
                    </button>

                    <div className={`driver-status ${(driverStatus || "Offline").toLowerCase()}`}>
                        <span className="status-dot"></span>
                        {isLocating ? "Locating..." : (driverStatus || "Offline")}
                    </div>

                    {currentUser && (
                        <div style={{ display: "flex", alignItems: "center", gap: "8px", marginLeft: "8px" }}>
                            <span style={{ fontSize: "12px", fontWeight: "700", color: "#0284c7", background: "#e0f2fe", border: "1px solid #bae6fd", padding: "4px 10px", borderRadius: "16px" }}>
                                🚚 {currentUser.name} (Municipal)
                            </span>
                            <button
                                onClick={logout}
                                style={{ padding: "6px 12px", borderRadius: "16px", background: "#f1f5f9", border: "1px solid #cbd5e1", color: "#334155", fontSize: "12px", fontWeight: "700", cursor: "pointer" }}
                            >
                                Logout
                            </button>
                        </div>
                    )}
                </div>
            </header>


            {/* ==========================================
                MAIN CONTENT
            ========================================== */}

            <main className="driver-content">

                {/* WELCOME BANNER */}
                <section className="welcome-card">
                    <div>
                        <div className="welcome-label">
                            <Radio size={15} />
                            LIVE GPS BROADCAST ACTIVE ({driverId})
                        </div>
                        <h2>Today's Collection Overview</h2>
                        <p>Real-time location sharing with Admin Dashboard & AI road routing.</p>
                    </div>
                    <Truck className="welcome-truck" size={58} />
                </section>


                {/* STATISTICS GRID */}
                <section className="stats-grid">
                    <div className="stat-card high-card">
                        <div className="stat-icon">
                            <AlertTriangle size={24} />
                        </div>
                        <div>
                            <span>High Priority</span>
                            <strong>{highCount}</strong>
                        </div>
                    </div>

                    <div className="stat-card medium-card">
                        <div className="stat-icon">
                            <Clock size={24} />
                        </div>
                        <div>
                            <span>Medium Priority</span>
                            <strong>{mediumCount}</strong>
                        </div>
                    </div>

                    <div className="stat-card low-card">
                        <div className="stat-icon">
                            <CheckCircle size={24} />
                        </div>
                        <div>
                            <span>Low Priority</span>
                            <strong>{lowCount}</strong>
                        </div>
                    </div>
                </section>


                {/* ======================================
                    BUILT-IN COLLECTION MAP SECTION
                ====================================== */}

                <section className="map-section-wrapper">
                    <div className="map-section-header">
                        <div>
                            <h2>Built-in Collection Map</h2>
                            <p>Interactive real-time map displaying driver position & AI prioritized waste sites.</p>
                        </div>

                        {/* MAP LEGEND */}
                        <div className="map-legend">
                            <span className="legend-item"><span className="legend-dot high"></span> High</span>
                            <span className="legend-item"><span className="legend-dot medium"></span> Medium</span>
                            <span className="legend-item"><span className="legend-dot low"></span> Low</span>
                            <span className="legend-item"><span className="legend-dot driver"></span> 🚛 Driver</span>
                        </div>
                    </div>

                    {/* GPS ERROR WARNING BANNER */}
                    {gpsError && (
                        <div className="gps-alert-banner">
                            <Compass size={16} />
                            <span>{gpsError}</span>
                        </div>
                    )}

                    {/* LEAFLET MAP */}
                    <CollectionMap
                        reports={pendingReports}
                        driverLocation={driverLocation}
                        selectedReportId={selectedReport?.id}
                        onSelectReport={(rep) => setSelectedReport(rep)}
                        routeCoordinates={routeData.coordinates}
                        routeStops={routeData.stops}
                    />
                </section>


                {/* ======================================
                    ROUTE CONTROL & OPTIMIZATION BAR
                ====================================== */}

                <section className="route-control-card">
                    <div className="route-control-header">
                        <div>
                            <h3>Optimized Collection Route</h3>
                            <p className="route-stats-summary">
                                {routeData.isCalculated ? (
                                    <>
                                        <strong>{routeData.stops.length}</strong> reports •{" "}
                                        <strong>{routeData.distanceKm} km</strong> • ~
                                        <strong>{routeData.durationMin} min</strong>
                                    </>
                                ) : (
                                    <>AI-optimized sequence based on severity priority and shortest road distance.</>
                                )}
                            </p>
                        </div>

                        <button
                            className="start-route-button"
                            onClick={handleCalculateRoute}
                            disabled={isCalculatingRoute || pendingReports.length === 0}
                        >
                            {isCalculatingRoute ? (
                                <>
                                    <RefreshCw size={18} className="spin-icon" />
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
                            <span>{routeData.error}</span>
                        </div>
                    )}

                    {/* OPTIMIZED STOPS SEQUENCE */}
                    {routeData.stops.length > 0 && (
                        <div className="route-stops-container">
                            <span className="stops-label">Collection Order:</span>
                            <div className="route-stops-grid">
                                {routeData.stops.map((stop, index) => {
                                    const isSelected = selectedReport?.id === stop.id;
                                    const severitySymbol =
                                        stop.severity === "High" ? "🔴" : (stop.severity === "Medium" ? "🟠" : "🟢");

                                    return (
                                        <div
                                            key={stop.id || index}
                                            className={`route-stop-chip ${stop.severity.toLowerCase()} ${isSelected ? "active" : ""}`}
                                            onClick={() => setSelectedReport(stop)}
                                        >
                                            <span className="stop-number">#{index + 1}</span>
                                            <span className="stop-severity">{severitySymbol}</span>
                                            <span className="stop-id">{stop.id}</span>
                                            <span className="stop-category">— {stop.category || "Waste"}</span>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    )}
                </section>


                {/* ======================================
                    REQUESTS HEADER & LIST
                ====================================== */}

                <section className="reports-section">
                    <div className="section-heading">
                        <div>
                            <h2>Collection Requests</h2>
                            <p>Reports automatically prioritized by AI severity.</p>
                        </div>
                        <span className="report-count">
                            {pendingReports.length} pending
                        </span>
                    </div>

                    {/* EMPTY STATE */}
                    {pendingReports.length === 0 ? (
                        <div className="empty-state">
                            <CheckCircle size={54} />
                            <h3>All Clear!</h3>
                            <p>There are currently no pending collection requests.</p>
                            <button className="empty-refresh-button" onClick={refreshReports}>
                                <RefreshCw size={17} />
                                Refresh
                            </button>
                        </div>
                    ) : (

                        /* REPORT LIST */
                        <div className="reports-list">
                            {pendingReports.map((report, index) => {
                                return (
                                    <article className="report-card" key={report.id || index}>

                                        {/* TOP BAR */}
                                        <div className="report-top">
                                            <div className="report-title-area">
                                                <span className={`severity-badge ${getSeverityClass(report.severity)}`}>
                                                    {report.severity || "Low"} Severity
                                                </span>
                                                <h3>{report.category || "Unknown Waste"}</h3>
                                                <p className="report-number">Report ID: {report.id}</p>
                                            </div>

                                            <div className="report-date">
                                                <Clock size={15} />
                                                {formatDate(report.createdAt)}
                                            </div>
                                        </div>

                                        {/* BODY */}
                                        <div className="report-body">
                                            {report.image && (
                                                <div className="report-photo">
                                                    <img src={report.image} alt="Reported waste" />
                                                    <div className="photo-label">
                                                        <Camera size={14} /> Citizen Photo
                                                    </div>
                                                </div>
                                            )}

                                            <div className="report-information">
                                                <div className="information-row">
                                                    <div className="information-icon">
                                                        <MapPin size={18} />
                                                    </div>
                                                    <div>
                                                        <span>GPS Location</span>
                                                        <strong>
                                                            {report.location?.latitude?.toFixed(6)},{" "}
                                                            {report.location?.longitude?.toFixed(6)}
                                                        </strong>
                                                    </div>
                                                </div>

                                                <div className="information-row">
                                                    <div className="information-icon">
                                                        <Package size={18} />
                                                    </div>
                                                    <div>
                                                        <span>Waste Category</span>
                                                        <strong>{report.category || "Unknown"}</strong>
                                                    </div>
                                                </div>

                                                <div className="information-row">
                                                    <div className="information-icon">
                                                        <Target size={18} />
                                                    </div>
                                                    <div>
                                                        <span>Objects Detected</span>
                                                        <strong>{report.objectCount ?? 0}</strong>
                                                    </div>
                                                </div>

                                                <div className="information-row">
                                                    <div className="information-icon">
                                                        <Target size={18} />
                                                    </div>
                                                    <div>
                                                        <span>AI Confidence</span>
                                                        <strong>{Math.round((report.confidence || 0) * 100)}%</strong>
                                                    </div>
                                                </div>
                                            </div>
                                        </div>

                                        {/* AI REASON */}
                                        <div className={`ai-reason ${getSeverityClass(report.severity)}`}>
                                            <div className="ai-reason-title">
                                                <AlertTriangle size={16} /> AI Severity Assessment
                                            </div>
                                            <p>{report.severityReason || "AI-generated severity assessment."}</p>
                                        </div>

                                        {/* ACTIONS */}
                                        <div className="report-actions">
                                            <button
                                                className="location-button"
                                                onClick={() => openLocation(report)}
                                            >
                                                <Navigation size={18} />
                                                View Location
                                            </button>

                                            <button
                                                className="details-button"
                                                onClick={() => setSelectedReport(report)}
                                            >
                                                View Details
                                            </button>

                                            <button
                                                className="collect-button"
                                                onClick={() => handleMarkCollected(report.id)}
                                            >
                                                <CheckCircle size={18} />
                                                Mark Collected
                                            </button>
                                        </div>

                                    </article>
                                );
                            })}
                        </div>
                    )}

                </section>

            </main>


            {/* ==========================================
                DETAIL MODAL
            ========================================== */}

            {selectedReport && (
                <div className="modal-overlay" onClick={() => setSelectedReport(null)}>
                    <div className="report-modal" onClick={(event) => event.stopPropagation()}>

                        <div className="modal-header">
                            <div>
                                <span className={`severity-badge ${getSeverityClass(selectedReport.severity)}`}>
                                    {selectedReport.severity} Severity
                                </span>
                                <h2>Report Details</h2>
                            </div>

                            <button className="modal-close" onClick={() => setSelectedReport(null)}>
                                ×
                            </button>
                        </div>

                        {selectedReport.image && (
                            <img className="modal-image" src={selectedReport.image} alt="Reported waste" />
                        )}

                        <div className="modal-details">
                            <div>
                                <span>Report ID</span>
                                <strong>{selectedReport.id}</strong>
                            </div>

                            <div>
                                <span>Waste Category</span>
                                <strong>{selectedReport.category}</strong>
                            </div>

                            <div>
                                <span>AI Confidence</span>
                                <strong>{Math.round((selectedReport.confidence || 0) * 100)}%</strong>
                            </div>

                            <div>
                                <span>Objects Detected</span>
                                <strong>{selectedReport.objectCount || 0}</strong>
                            </div>

                            <div>
                                <span>Latitude</span>
                                <strong>{selectedReport.location?.latitude}</strong>
                            </div>

                            <div>
                                <span>Longitude</span>
                                <strong>{selectedReport.location?.longitude}</strong>
                            </div>

                            <div className="modal-full">
                                <span>AI Severity Reason</span>
                                <strong>{selectedReport.severityReason || "No reason available."}</strong>
                            </div>
                        </div>

                        <div className="modal-actions">
                            <button className="location-button" onClick={() => openLocation(selectedReport)}>
                                <Navigation size={18} />
                                Open in Maps
                            </button>

                            <button className="collect-button" onClick={() => handleMarkCollected(selectedReport.id)}>
                                <CheckCircle size={18} />
                                Mark Collected
                            </button>
                        </div>

                    </div>
                </div>
            )}

        </div>
    );
}

export default DriverDashboard;