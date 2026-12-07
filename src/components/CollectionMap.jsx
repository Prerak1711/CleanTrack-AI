import React, { useEffect, useMemo, useRef, useState, useCallback } from "react";
import { MapContainer, TileLayer, Marker, Popup, Polyline, Circle, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

// Fix default leaflet marker asset URLs
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
    iconRetinaUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
    iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
    shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
});

// Custom Driver Icon
const createDriverIcon = (status = "Online", isSelected = false) => {
    let bg = "linear-gradient(135deg, #15803d, #166534)";
    let shadowColor = "rgba(21, 128, 61, 0.45)";

    if (status === "Stale") {
        bg = "linear-gradient(135deg, #d97706, #b45309)";
        shadowColor = "rgba(217, 119, 6, 0.45)";
    } else if (status === "Offline") {
        bg = "linear-gradient(135deg, #64748b, #475569)";
        shadowColor = "rgba(100, 116, 139, 0.45)";
    }

    const scale = isSelected ? "transform: scale(1.2); z-index: 1000;" : "";

    return L.divIcon({
        className: "custom-driver-marker",
        html: `
            <div style="
                width: 44px;
                height: 44px;
                background: ${bg};
                border: 3px solid #ffffff;
                border-radius: 50%;
                display: flex;
                align-items: center;
                justify-content: center;
                box-shadow: 0 4px 14px ${shadowColor};
                font-size: 20px;
                cursor: pointer;
                ${scale}
                transition: transform 0.2s ease;
            ">
                🚛
            </div>
        `,
        iconSize: [44, 44],
        iconAnchor: [22, 22],
        popupAnchor: [0, -22]
    });
};

// Custom Hotspot Icon
const createHotspotIcon = (riskLevel, riskScore, hasMedical, isSelected) => {
    let color = "#dc2626"; // High
    let bg = "#fef2f2";
    let iconSymbol = hasMedical ? "☣️" : "🚨";

    if (riskLevel === "Medium" || riskLevel === "MEDIUM") {
        color = "#ea580c";
        bg = "#fff7ed";
        iconSymbol = "⚠️";
    } else if (riskLevel === "Low" || riskLevel === "LOW") {
        color = "#ca8a04";
        bg = "#fefce8";
        iconSymbol = "📍";
    }

    return L.divIcon({
        className: "custom-hotspot-marker",
        html: `
            <div style="
                position: relative;
                width: 42px;
                height: 42px;
                background: ${bg};
                border: 2.5px solid ${color};
                border-radius: 50%;
                display: flex;
                align-items: center;
                justify-content: center;
                box-shadow: 0 4px 14px ${color}66;
                font-size: 20px;
                cursor: pointer;
                ${isSelected ? "transform: scale(1.3); z-index: 1100; outline: 3px solid " + color + ";" : ""}
                transition: all 0.2s ease;
            ">
                ${iconSymbol}
                <span style="
                    position: absolute;
                    top: -7px;
                    right: -7px;
                    background: ${color};
                    color: white;
                    font-size: 9px;
                    font-weight: 800;
                    padding: 1px 4px;
                    border-radius: 8px;
                    border: 1.5px solid white;
                    box-shadow: 0 1px 4px rgba(0,0,0,0.3);
                ">
                    ${riskScore}
                </span>
            </div>
        `,
        iconSize: [42, 42],
        iconAnchor: [21, 21],
        popupAnchor: [0, -21]
    });
};

// Custom Report Icon
const createReportIcon = (severity, stopIndex, isSelected) => {
    let color = "#16a34a"; // Low
    let bg = "#f0fdf4";
    let iconSymbol = "🟢";

    if (severity === "High") {
        color = "#dc2626";
        bg = "#fef2f2";
        iconSymbol = "🔴";
    } else if (severity === "Medium") {
        color = "#d97706";
        bg = "#fffbeb";
        iconSymbol = "🟠";
    }

    const badgeText = typeof stopIndex === "number" ? stopIndex : "";

    return L.divIcon({
        className: "custom-report-marker",
        html: `
            <div style="
                position: relative;
                width: 38px;
                height: 38px;
                background: ${bg};
                border: 2px solid ${color};
                border-radius: 50%;
                display: flex;
                align-items: center;
                justify-content: center;
                box-shadow: 0 3px 10px rgba(0, 0, 0, 0.2);
                font-size: 16px;
                cursor: pointer;
                ${isSelected ? "transform: scale(1.25); z-index: 999; outline: 3px solid " + color + ";" : ""}
                transition: all 0.2s ease;
            ">
                ${iconSymbol}
                ${badgeText !== "" ? `
                    <span style="
                        position: absolute;
                        top: -6px;
                        right: -6px;
                        background: ${color};
                        color: white;
                        font-size: 10px;
                        font-weight: 800;
                        width: 18px;
                        height: 18px;
                        border-radius: 50%;
                        display: flex;
                        align-items: center;
                        justify-content: center;
                        border: 1.5px solid white;
                        box-shadow: 0 1px 4px rgba(0,0,0,0.3);
                    ">
                        ${badgeText}
                    </span>
                ` : ""}
            </div>
        `,
        iconSize: [38, 38],
        iconAnchor: [19, 19],
        popupAnchor: [0, -19]
    });
};

// Stable Map controller to adjust view when selection or points change WITHOUT animation shaking
function MapBoundsController({ points, selectedPoint, resetTrigger }) {
    const map = useMap();
    const prevTargetKeyRef = useRef(null);
    const initialFitDoneRef = useRef(false);

    // Ensure Leaflet recalculates container dimensions cleanly after layout settles
    useEffect(() => {
        const timer = setTimeout(() => {
            try {
                map.invalidateSize();
            } catch {
                // Ignore if map was unmounted
            }
        }, 250);
        return () => clearTimeout(timer);
    }, [map]);

    // Zoom & Focus to a newly selected hotspot / report ONLY when target actually changes
    useEffect(() => {
        if (
            selectedPoint &&
            typeof selectedPoint.lat === "number" &&
            typeof selectedPoint.lng === "number" &&
            !isNaN(selectedPoint.lat) &&
            !isNaN(selectedPoint.lng)
        ) {
            const newKey = `${selectedPoint.lat.toFixed(5)},${selectedPoint.lng.toFixed(5)}`;
            if (prevTargetKeyRef.current !== newKey) {
                prevTargetKeyRef.current = newKey;
                map.stop(); // Stop any pending animation immediately to prevent canvas jitter/shake
                map.flyTo([selectedPoint.lat, selectedPoint.lng], 16, {
                    duration: 0.8,
                    easeLinearity: 0.25,
                });
            }
            return;
        }

        // When selection is cleared (selectedPoint is null after being set), fit all points smoothly
        if (!selectedPoint && prevTargetKeyRef.current !== null) {
            prevTargetKeyRef.current = null;
            if (points && points.length > 0) {
                const validPoints = points.filter(
                    (p) => Array.isArray(p) && p.length === 2 && typeof p[0] === "number" && typeof p[1] === "number" && !isNaN(p[0]) && !isNaN(p[1])
                );
                if (validPoints.length > 0) {
                    map.stop();
                    const bounds = L.latLngBounds(validPoints);
                    map.fitBounds(bounds, { padding: [45, 45], maxZoom: 15 });
                }
            }
        }
    }, [selectedPoint, map, points]);

    // Initial mount bounds fit (fires only once)
    useEffect(() => {
        if (!initialFitDoneRef.current && points && points.length > 0 && !selectedPoint) {
            const validPoints = points.filter(
                (p) => Array.isArray(p) && p.length === 2 && typeof p[0] === "number" && typeof p[1] === "number" && !isNaN(p[0]) && !isNaN(p[1])
            );
            if (validPoints.length > 0) {
                initialFitDoneRef.current = true;
                const bounds = L.latLngBounds(validPoints);
                map.fitBounds(bounds, { padding: [50, 50], maxZoom: 15 });
            }
        }
    }, [points, selectedPoint, map]);

    // Explicit manual reset trigger
    useEffect(() => {
        if (resetTrigger > 0 && points && points.length > 0) {
            prevTargetKeyRef.current = null;
            const validPoints = points.filter(
                (p) => Array.isArray(p) && p.length === 2 && typeof p[0] === "number" && typeof p[1] === "number" && !isNaN(p[0]) && !isNaN(p[1])
            );
            if (validPoints.length > 0) {
                map.stop();
                const bounds = L.latLngBounds(validPoints);
                map.fitBounds(bounds, { padding: [45, 45], maxZoom: 15 });
            }
        }
    }, [resetTrigger, points, map]);

    return null;
}

function CollectionMap({
    reports = [],
    driverLocation = null,
    driverLocations = [],
    hotspots = [],
    selectedReportId = null,
    selectedDriverId = null,
    selectedAreaId = null,
    selectedHotspotId = null,
    zones = [],
    onSelectReport = () => {},
    onSelectDriver = () => {},
    onSelectZone = () => {},
    onSelectHotspot = () => {},
    onInspectHotspotReports = () => {},
    onCreateInspectionTask = () => {},
    onClearSelection = null,
    showHotspotsLayer = true,
    routeCoordinates = [],
    routeStops = [],
    height = null,
}) {
    const defaultCenter = [23.0225, 72.5714];
    const [resetCount, setResetCount] = useState(0);

    // Combine driver locations and guard against malformed coordinates
    const activeDrivers = useMemo(() => {
        const list = (Array.isArray(driverLocations) ? driverLocations : [])
            .filter(
                (d) =>
                    d &&
                    typeof d.latitude === "number" &&
                    typeof d.longitude === "number" &&
                    Number.isFinite(d.latitude) &&
                    Number.isFinite(d.longitude)
            )
            .map((d) => ({
                ...d,
                driverId: String(d.driverId || "driver-01"),
            }));

        if (
            driverLocation &&
            typeof driverLocation.latitude === "number" &&
            typeof driverLocation.longitude === "number" &&
            Number.isFinite(driverLocation.latitude) &&
            Number.isFinite(driverLocation.longitude)
        ) {
            const safeDriverId = String(driverLocation.driverId || "driver-01");
            if (!list.some((d) => d.driverId === safeDriverId)) {
                list.push({
                    driverId: safeDriverId,
                    driverName: driverLocation.driverName || "Driver",
                    latitude: driverLocation.latitude,
                    longitude: driverLocation.longitude,
                    updatedAt: driverLocation.updatedAt || new Date().toISOString(),
                    status: driverLocation.status || "Online",
                });
            }
        }
        return list;
    }, [driverLocations, driverLocation]);

    // Filter valid reports with coordinates
    const validReports = useMemo(() => {
        return reports.filter((r) => {
            const lat = r?.location?.latitude;
            const lng = r?.location?.longitude;
            return typeof lat === "number" && typeof lng === "number" && !isNaN(lat) && !isNaN(lng);
        });
    }, [reports]);

    // Group identical / overlapping coordinates and apply slight radial offset so all pins remain visible & clickable
    const reportsWithDispersedPositions = useMemo(() => {
        const coordMap = new Map();
        
        validReports.forEach((r) => {
            const key = `${r.location.latitude.toFixed(5)},${r.location.longitude.toFixed(5)}`;
            if (!coordMap.has(key)) coordMap.set(key, []);
            coordMap.get(key).push(r);
        });

        return validReports.map((report) => {
            const key = `${report.location.latitude.toFixed(5)},${report.location.longitude.toFixed(5)}`;
            const group = coordMap.get(key);
            if (!group || group.length <= 1) {
                return { report, lat: report.location.latitude, lng: report.location.longitude };
            }

            const indexInGroup = group.findIndex((item) => item.id === report.id);
            if (indexInGroup === 0) {
                return { report, lat: report.location.latitude, lng: report.location.longitude };
            }

            // Disperse in a small circle (~15-20m radius) so every pin is distinct
            const angle = (2 * Math.PI * indexInGroup) / group.length;
            const offsetDist = 0.00018;
            const latOffset = offsetDist * Math.cos(angle);
            const lngOffset = (offsetDist / Math.max(0.1, Math.cos((report.location.latitude * Math.PI) / 180))) * Math.sin(angle);

            return {
                report,
                lat: report.location.latitude + latOffset,
                lng: report.location.longitude + lngOffset,
            };
        });
    }, [validReports]);

    // Memoized Points for auto bounds
    const pointsForBounds = useMemo(() => {
        const pts = [];
        activeDrivers.forEach((d) => {
            if (typeof d.latitude === "number" && typeof d.longitude === "number") {
                pts.push([d.latitude, d.longitude]);
            }
        });
        reportsWithDispersedPositions.forEach(({ lat, lng }) => {
            pts.push([lat, lng]);
        });
        if (showHotspotsLayer && Array.isArray(hotspots)) {
            hotspots.forEach((h) => {
                if (typeof h.latitude === "number" && typeof h.longitude === "number") {
                    pts.push([h.latitude, h.longitude]);
                }
            });
        }
        return pts;
    }, [activeDrivers, reportsWithDispersedPositions, showHotspotsLayer, hotspots]);

    // Selected point for zooming
    const selectedPoint = useMemo(() => {
        if (selectedHotspotId && Array.isArray(hotspots)) {
            const targetHotspot = hotspots.find((h) => h.id === selectedHotspotId);
            if (targetHotspot && typeof targetHotspot.latitude === "number" && typeof targetHotspot.longitude === "number") {
                return { lat: targetHotspot.latitude, lng: targetHotspot.longitude };
            }
        }
        if (selectedReportId) {
            const targetReport = validReports.find((r) => r.id === selectedReportId);
            if (targetReport && typeof targetReport.location?.latitude === "number") {
                return { lat: targetReport.location.latitude, lng: targetReport.location.longitude };
            }
        }
        if (selectedDriverId) {
            const targetDriver = activeDrivers.find((d) => d.driverId === selectedDriverId);
            if (targetDriver && typeof targetDriver.latitude === "number") {
                return { lat: targetDriver.latitude, lng: targetDriver.longitude };
            }
        }
        if (selectedAreaId) {
            const targetZone = zones.find((z) => z.id === selectedAreaId);
            if (targetZone && targetZone.center) {
                return { lat: targetZone.center.lat, lng: targetZone.center.lng };
            }
        }
        return null;
    }, [selectedHotspotId, selectedReportId, selectedDriverId, selectedAreaId, hotspots, validReports, activeDrivers, zones]);

    const center = pointsForBounds.length > 0 ? pointsForBounds[0] : defaultCenter;

    const hasActiveSelection = Boolean(selectedHotspotId || selectedReportId || selectedDriverId || selectedAreaId);

    const handleResetAllView = useCallback(() => {
        setResetCount((c) => c + 1);
        if (onClearSelection) {
            onClearSelection();
        }
    }, [onClearSelection]);

    const getStopOrderIndex = (reportId) => {
        if (!routeStops || routeStops.length === 0) return null;
        const idx = routeStops.findIndex((stop) => stop.id === reportId);
        return idx !== -1 ? idx + 1 : null;
    };

    const formatTimeAgo = (isoString) => {
        if (!isoString) return "Unknown";
        const date = new Date(isoString);
        if (isNaN(date.getTime())) return "Unknown";
        const seconds = Math.floor((Date.now() - date.getTime()) / 1000);
        if (seconds < 10) return "Just now";
        if (seconds < 60) return `${seconds}s ago`;
        const mins = Math.floor(seconds / 60);
        if (mins < 60) return `${mins}m ago`;
        return date.toLocaleTimeString();
    };

    return (
        <div className="collection-map-wrapper" style={{ width: "100%", height: height || "clamp(300px, 45vh, 520px)", borderRadius: "18px", overflow: "hidden", position: "relative" }}>
            
            {/* FLOATING OVERLAY: VIEW ALL SITES & RESET ZOOM BUTTON */}
            {hasActiveSelection && (
                <div style={{
                    position: "absolute",
                    top: "14px",
                    right: "14px",
                    zIndex: 1000,
                    display: "flex",
                    alignItems: "center",
                    gap: "8px",
                    background: "rgba(255, 255, 255, 0.96)",
                    backdropFilter: "blur(8px)",
                    padding: "6px 12px",
                    borderRadius: "12px",
                    boxShadow: "0 4px 18px rgba(0, 0, 0, 0.15)",
                    border: "1.5px solid #16a34a",
                    animation: "fadeIn 0.2s ease"
                }}>
                    <span style={{ fontSize: "12px", fontWeight: "700", color: "#0f241d" }}>
                        🎯 Single Item Focused
                    </span>
                    <button
                        type="button"
                        onClick={handleResetAllView}
                        style={{
                            background: "#16a34a",
                            color: "white",
                            border: "none",
                            padding: "5px 10px",
                            borderRadius: "8px",
                            fontSize: "11px",
                            fontWeight: "800",
                            cursor: "pointer",
                            display: "flex",
                            alignItems: "center",
                            gap: "4px",
                            boxShadow: "0 2px 6px rgba(22, 163, 74, 0.3)"
                        }}
                    >
                        🗺️ View All Hotspots & Sites
                    </button>
                </div>
            )}

            <MapContainer
                center={center}
                zoom={13}
                style={{ width: "100%", height: "100%" }}
                scrollWheelZoom={true}
            >
                <TileLayer
                    attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                    url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                />

                <MapBoundsController
                    points={pointsForBounds}
                    selectedPoint={selectedPoint}
                    resetTrigger={resetCount}
                />

                {/* ZONE / AREA OVERLAY CIRCLES */}
                {zones.map((zone) => {
                    if (!zone.center || typeof zone.center.lat !== "number") return null;
                    const isSelected = selectedAreaId === zone.id;
                    const color = zone.stats?.badgeColor || zone.color || "#16a34a";

                    return (
                        <Circle
                            key={zone.id}
                            center={[zone.center.lat, zone.center.lng]}
                            radius={(zone.radiusKm || 3) * 1000}
                            pathOptions={{
                                color,
                                fillColor: color,
                                fillOpacity: isSelected ? 0.25 : 0.08,
                                weight: isSelected ? 3.5 : 1.5,
                                dashArray: isSelected ? "none" : "4, 4"
                            }}
                            eventHandlers={{
                                click: () => onSelectZone(zone),
                            }}
                        >
                            <Popup>
                                <div style={{ textAlign: "center", padding: "4px", fontFamily: "sans-serif" }}>
                                    <strong style={{ fontSize: "14px", color }}>{zone.name}</strong>
                                    <p style={{ fontSize: "11px", color: "#64748b", margin: "2px 0 6px" }}>{zone.subtitle}</p>
                                    <div style={{ background: "#f8fafc", padding: "6px", borderRadius: "6px", fontSize: "12px", marginBottom: "6px" }}>
                                        Cleanliness Score: <strong style={{ color }}>{zone.stats?.score ?? 100}%</strong>
                                        <br />
                                        Collection Rate: <strong>{zone.stats?.collectionRate ?? 100}%</strong>
                                    </div>
                                    <button
                                        onClick={() => onSelectZone(zone)}
                                        style={{
                                            width: "100%",
                                            padding: "5px",
                                            background: color,
                                            color: "white",
                                            border: "none",
                                            borderRadius: "6px",
                                            fontSize: "11px",
                                            fontWeight: "600",
                                            cursor: "pointer"
                                        }}
                                    >
                                        Inspect Area Details
                                    </button>
                                </div>
                            </Popup>
                        </Circle>
                    );
                })}

                {/* ILLEGAL DUMPING HOTSPOTS DANGER ZONES & MARKERS */}
                {showHotspotsLayer && Array.isArray(hotspots) && hotspots.map((hotspot) => {
                    if (typeof hotspot.latitude !== "number" || typeof hotspot.longitude !== "number") return null;
                    const isSelected = hotspot.id === selectedHotspotId;
                    const riskColor = hotspot.risk_level === "HIGH" ? "#dc2626" : (hotspot.risk_level === "MEDIUM" ? "#ea580c" : "#ca8a04");
                    const radius = hotspot.radius_meters || 100;

                    return (
                        <React.Fragment key={hotspot.id}>
                            {/* Danger Zone Radius Circle */}
                            <Circle
                                center={[hotspot.latitude, hotspot.longitude]}
                                radius={radius}
                                pathOptions={{
                                    color: riskColor,
                                    fillColor: riskColor,
                                    fillOpacity: isSelected ? 0.35 : 0.15,
                                    weight: isSelected ? 3.5 : 2,
                                    dashArray: hotspot.risk_level === "HIGH" ? "none" : "6, 6"
                                }}
                                eventHandlers={{
                                    click: () => onSelectHotspot(hotspot),
                                }}
                            />

                            {/* Hotspot Center Beacon Marker */}
                            <Marker
                                position={[hotspot.latitude, hotspot.longitude]}
                                icon={createHotspotIcon(hotspot.risk_level, hotspot.risk_score, hotspot.has_medical_waste, isSelected)}
                                eventHandlers={{
                                    click: () => onSelectHotspot(hotspot),
                                }}
                            >
                                <Popup>
                                    <div style={{ width: "230px", fontFamily: "sans-serif" }}>
                                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" }}>
                                            <span style={{
                                                fontSize: "11px",
                                                fontWeight: "800",
                                                padding: "3px 8px",
                                                borderRadius: "10px",
                                                background: hotspot.risk_level === "HIGH" ? "#fef2f2" : (hotspot.risk_level === "MEDIUM" ? "#fff7ed" : "#fefce8"),
                                                color: riskColor,
                                                border: `1px solid ${riskColor}55`,
                                                textTransform: "uppercase"
                                            }}>
                                                🚨 {hotspot.risk_level} Risk Hotspot
                                            </span>
                                            <span style={{
                                                fontSize: "12px",
                                                fontWeight: "900",
                                                color: riskColor
                                            }}>
                                                {hotspot.risk_score}/100
                                            </span>
                                        </div>

                                        <h4 style={{ margin: "2px 0 4px", fontSize: "14px", fontWeight: "800", color: "#0f172a" }}>
                                            {hotspot.dominant_category || "Dumping Hotspot"}
                                        </h4>

                                        {hotspot.has_medical_waste && (
                                            <div style={{
                                                background: "#fef2f2",
                                                border: "1px solid #fecaca",
                                                color: "#b91c1c",
                                                padding: "4px 6px",
                                                borderRadius: "6px",
                                                fontSize: "11px",
                                                fontWeight: "700",
                                                marginBottom: "6px",
                                                display: "flex",
                                                alignItems: "center",
                                                gap: "4px"
                                            }}>
                                                ☣️ Medical Waste Pattern Detected
                                            </div>
                                        )}

                                        <div style={{ background: "#f8fafc", padding: "6px 8px", borderRadius: "8px", fontSize: "11px", marginBottom: "8px", lineHeight: "1.5" }}>
                                            <div><strong>Reports:</strong> {hotspot.report_count} | <strong>Unique Dates:</strong> {hotspot.unique_dates}</div>
                                            <div style={{ color: "#475569", marginTop: "2px" }}>
                                                <strong>Pattern:</strong> {hotspot.pattern || "Recurring waste dumping"}
                                            </div>
                                            {hotspot.last_reported && (
                                                <div style={{ color: "#64748b", fontSize: "10px", marginTop: "2px" }}>
                                                    🕒 Latest: {new Date(hotspot.last_reported).toLocaleDateString()}
                                                </div>
                                            )}
                                        </div>

                                        <div style={{ display: "flex", flexDirection: "column", gap: "5px" }}>
                                            <button
                                                onClick={() => onInspectHotspotReports(hotspot)}
                                                style={{
                                                    width: "100%",
                                                    padding: "6px",
                                                    background: riskColor,
                                                    color: "white",
                                                    border: "none",
                                                    borderRadius: "6px",
                                                    fontSize: "11px",
                                                    fontWeight: "700",
                                                    cursor: "pointer"
                                                }}
                                            >
                                                🔍 Review Hotspot Reports ({hotspot.report_count})
                                            </button>

                                            <button
                                                onClick={() => onCreateInspectionTask(hotspot)}
                                                style={{
                                                    width: "100%",
                                                    padding: "5px",
                                                    background: "#ffffff",
                                                    color: "#0f172a",
                                                    border: "1px solid #cbd5e1",
                                                    borderRadius: "6px",
                                                    fontSize: "11px",
                                                    fontWeight: "600",
                                                    cursor: "pointer"
                                                }}
                                            >
                                                📋 Create Inspection Task
                                            </button>

                                            <button
                                                onClick={handleResetAllView}
                                                style={{
                                                    width: "100%",
                                                    padding: "4px",
                                                    background: "#f1f5f9",
                                                    color: "#475569",
                                                    border: "1px solid #e2e8f0",
                                                    borderRadius: "6px",
                                                    fontSize: "10.5px",
                                                    fontWeight: "600",
                                                    cursor: "pointer"
                                                }}
                                            >
                                                🗺️ View All Hotspots
                                            </button>
                                        </div>
                                    </div>
                                </Popup>
                            </Marker>
                        </React.Fragment>
                    );
                })}

                {/* DRIVER MARKERS */}
                {activeDrivers.map((driver) => {
                    const isSelected = driver.driverId === selectedDriverId;
                    const status = driver.status || "Online";

                    return (
                        <Marker
                            key={driver.driverId}
                            position={[driver.latitude, driver.longitude]}
                            icon={createDriverIcon(status, isSelected)}
                            eventHandlers={{
                                click: () => onSelectDriver(driver),
                            }}
                        >
                            <Popup>
                                <div style={{ textAlign: "left", width: "210px", fontFamily: "sans-serif" }}>
                                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" }}>
                                        <strong style={{ fontSize: "14px", color: "#166534" }}>
                                            🚛 {driver.driverName ? `${driver.driverName} (${String(driver.driverId).length > 10 ? String(driver.driverId).slice(0, 8) + "..." : String(driver.driverId)})` : String(driver.driverId)}
                                        </strong>
                                        <span style={{
                                            fontSize: "11px",
                                            fontWeight: "700",
                                            padding: "2px 8px",
                                            borderRadius: "10px",
                                            background: status === "Online" ? "#e6f7ec" : (status === "Stale" ? "#fffbeb" : "#f1f5f9"),
                                            color: status === "Online" ? "#15803d" : (status === "Stale" ? "#d97706" : "#64748b"),
                                            border: `1px solid ${status === "Online" ? "#c2ebd0" : (status === "Stale" ? "#fde68a" : "#cbd5e1")}`
                                        }}>
                                            {status}
                                        </span>
                                    </div>

                                    <div style={{ background: "#f8fafc", padding: "8px", borderRadius: "8px", fontSize: "12px", marginBottom: "8px" }}>
                                        <div><strong>Latitude:</strong> {driver.latitude.toFixed(6)}</div>
                                        <div><strong>Longitude:</strong> {driver.longitude.toFixed(6)}</div>
                                        <div style={{ marginTop: "4px", color: "#64748b", fontSize: "11px" }}>
                                            🕒 Last update: {formatTimeAgo(driver.updatedAt)}
                                        </div>
                                    </div>

                                    <button
                                        onClick={() => onSelectDriver(driver)}
                                        style={{
                                            width: "100%",
                                            padding: "6px",
                                            background: "#166534",
                                            color: "white",
                                            border: "none",
                                            borderRadius: "6px",
                                            fontSize: "12px",
                                            fontWeight: "600",
                                            cursor: "pointer"
                                        }}
                                    >
                                        Inspect Driver Route
                                    </button>
                                </div>
                            </Popup>
                        </Marker>
                    );
                })}

                {/* REPORT MARKERS */}
                {reportsWithDispersedPositions.map(({ report, lat, lng }) => {
                    const isSelected = report.id === selectedReportId;
                    const stopIndex = getStopOrderIndex(report.id);

                    return (
                        <Marker
                            key={report.id || `${lat}-${lng}`}
                            position={[lat, lng]}
                            icon={createReportIcon(report.severity, stopIndex, isSelected)}
                            eventHandlers={{
                                click: () => onSelectReport(report),
                            }}
                        >
                            <Popup>
                                <div style={{ width: "210px", fontFamily: "sans-serif" }}>
                                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" }}>
                                        <span style={{
                                            fontSize: "11px",
                                            fontWeight: "700",
                                            padding: "2px 8px",
                                            borderRadius: "10px",
                                            background: report.severity === "High" ? "#fef2f2" : (report.severity === "Medium" ? "#fffbeb" : "#f0fdf4"),
                                            color: report.severity === "High" ? "#dc2626" : (report.severity === "Medium" ? "#d97706" : "#16a34a"),
                                            border: `1px solid ${report.severity === "High" ? "#fecaca" : (report.severity === "Medium" ? "#fde68a" : "#bbf7d0")}`
                                        }}>
                                            {report.severity || "Low"} Severity
                                        </span>
                                        {stopIndex && (
                                            <span style={{ fontSize: "11px", fontWeight: "800", color: "#166534" }}>
                                                Stop #{stopIndex}
                                            </span>
                                        )}
                                    </div>

                                    <h4 style={{ margin: "4px 0", fontSize: "15px", color: "#0f172a" }}>
                                        {report.category || "Waste Report"}
                                    </h4>

                                    <p style={{ margin: "2px 0 6px", fontSize: "11px", color: "#64748b", fontFamily: "monospace" }}>
                                        ID: {report.id}
                                    </p>

                                    <div style={{ background: "#f8fafc", padding: "6px 8px", borderRadius: "6px", fontSize: "12px", marginBottom: "8px" }}>
                                        <div><strong>Objects:</strong> {report.objectCount ?? 0}</div>
                                        <div><strong>AI Confidence:</strong> {Math.round((report.confidence || 0) * 100)}%</div>
                                        <div style={{ marginTop: "2px", color: "#64748b", fontSize: "11px" }}>
                                            📍 {report.location.latitude.toFixed(5)}, {report.location.longitude.toFixed(5)}
                                        </div>
                                    </div>

                                    <button
                                        onClick={() => onSelectReport(report)}
                                        style={{
                                            width: "100%",
                                            padding: "6px",
                                            background: "#166534",
                                            color: "white",
                                            border: "none",
                                            borderRadius: "6px",
                                            fontSize: "12px",
                                            fontWeight: "600",
                                            cursor: "pointer"
                                        }}
                                    >
                                        Select Report
                                    </button>
                                </div>
                            </Popup>
                        </Marker>
                    );
                })}

                {/* OSRM ROUTE POLYLINE */}
                {routeCoordinates && routeCoordinates.length > 1 && (
                    <Polyline
                        positions={routeCoordinates}
                        pathOptions={{
                            color: "#16a34a",
                            weight: 5,
                            opacity: 0.85,
                            dashArray: "1, 0",
                            lineCap: "round",
                            lineJoin: "round"
                        }}
                    />
                )}
            </MapContainer>
        </div>
    );
}

export default CollectionMap;
